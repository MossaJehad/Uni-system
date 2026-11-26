import { prisma } from "@/lib/prisma";
import { computeInvoiceTotals, roundCents } from "@/lib/domain/billing";

/**
 * Synchronizes (or creates) a student's semester invoice based on active
 * ENROLLED/COMPLETED course credits, mandatory term fees, and any existing
 * scholarships/adjustments/payments.
 */
export async function syncStudentSemesterInvoice(
  studentId: string,
  semesterId: string
) {
  const [student, semester, enrollments] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: { id: true, studentNumber: true },
    }),
    prisma.semester.findUnique({
      where: { id: semesterId },
    }),
    prisma.enrollment.findMany({
      where: {
        studentId,
        section: { semesterId },
        status: { in: ["ENROLLED", "COMPLETED"] },
      },
      include: {
        section: {
          include: {
            course: { select: { code: true, title: true, credits: true } },
          },
        },
      },
    }),
  ]);

  if (!student || !semester) return null;

  const totalCredits = enrollments.reduce(
    (sum, e) => sum + e.section.course.credits,
    0
  );

  const existing = await prisma.invoice.findUnique({
    where: {
      studentId_semesterId: { studentId, semesterId },
    },
    include: {
      items: true,
      payments: true,
    },
  });

  if (existing && existing.status === "VOID") {
    return existing;
  }

  // If no existing invoice and 0 credits, nothing to generate
  if (!existing && totalCredits === 0) {
    return null;
  }

  const dueDate =
    existing?.dueDate ??
    new Date(semester.startDate.getTime() + 1000 * 60 * 60 * 24 * 30);

  let invoiceId = existing?.id;

  if (!existing) {
    const cleanCode = semester.code.replace(/[^A-Z0-9]/gi, "").toUpperCase();
    const cleanStu = student.studentNumber.slice(-4);
    const invoiceNumber = `INV-${cleanCode}-${cleanStu}`;

    const created = await prisma.invoice.create({
      data: {
        invoiceNumber,
        studentId,
        semesterId,
        dueDate,
        status: "ISSUED",
      },
    });
    invoiceId = created.id;
  }

  // Replace auto-generated TUITION item and ensure mandatory fee exists when credits > 0
  await prisma.invoiceItem.deleteMany({
    where: {
      invoiceId: invoiceId!,
      type: "TUITION",
    },
  });

  const newItems: Array<{
    invoiceId: string;
    type: "TUITION" | "FEE";
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }> = [];

  if (totalCredits > 0) {
    newItems.push({
      invoiceId: invoiceId!,
      type: "TUITION",
      description: `Undergraduate Tuition (${semester.name} — ${totalCredits} credits)`,
      quantity: totalCredits,
      unitPrice: semester.tuitionPerCredit,
      amount: roundCents(totalCredits * semester.tuitionPerCredit),
    });

    const hasMandatoryFee = existing?.items.some(
      (i) =>
        i.type === "FEE" &&
        i.description.toLowerCase().includes("university registration & student services")
    );
    if (!hasMandatoryFee && semester.mandatoryFees > 0) {
      newItems.push({
        invoiceId: invoiceId!,
        type: "FEE",
        description: "University Registration & Student Services Fee",
        quantity: 1,
        unitPrice: semester.mandatoryFees,
        amount: roundCents(semester.mandatoryFees),
      });
    }
  }

  if (newItems.length > 0) {
    await prisma.invoiceItem.createMany({ data: newItems });
  }

  return recalculateInvoice(invoiceId!);
}

export async function recalculateInvoice(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { items: true, payments: true },
  });
  if (!invoice) return null;

  const totals = computeInvoiceTotals({
    items: invoice.items,
    payments: invoice.payments,
    dueDate: invoice.dueDate,
    currentStatus: invoice.status,
  });

  return prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      totalAmount: totals.totalAmount,
      amountPaid: totals.amountPaid,
      balanceDue: totals.balanceDue,
      status: totals.status,
    },
    include: {
      items: true,
      payments: {
        include: {
          recordedBy: {
            select: { firstName: true, lastName: true },
          },
        },
        orderBy: { paidAt: "desc" },
      },
      student: {
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          department: { select: { code: true, name: true } },
        },
      },
      semester: true,
    },
  });
}
