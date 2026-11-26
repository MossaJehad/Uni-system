import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { roundCents } from "@/lib/domain/billing";

export async function GET(request: Request) {
  try {
    const user = await requireApiUser(["ADMIN", "STUDENT"]);
    const { searchParams } = new URL(request.url);
    const semesterId = searchParams.get("semesterId") || undefined;
    const status = searchParams.get("status") || undefined;
    const studentIdParam = searchParams.get("studentId") || undefined;

    const where: Record<string, unknown> = {};
    if (semesterId) where.semesterId = semesterId;
    if (status) where.status = status;

    if (user.role === "STUDENT") {
      if (!user.studentProfileId) {
        throw new ApiError(404, "Student profile not found.");
      }
      where.studentId = user.studentProfileId;
    } else if (studentIdParam) {
      where.studentId = studentIdParam;
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        student: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
            department: { select: { code: true, name: true } },
          },
        },
        semester: true,
        items: { orderBy: { id: "asc" } },
        payments: {
          include: {
            recordedBy: { select: { firstName: true, lastName: true } },
          },
          orderBy: { paidAt: "desc" },
        },
      },
      orderBy: [{ semester: { startDate: "desc" } }, { invoiceNumber: "asc" }],
    });

    const nonVoid = invoices.filter((i) => i.status !== "VOID");
    const summary = {
      count: nonVoid.length,
      totalBilled: roundCents(nonVoid.reduce((s, i) => s + i.totalAmount, 0)),
      totalScholarships: roundCents(
        nonVoid.reduce((s, i) => s + i.discountTotal, 0)
      ),
      totalCollected: roundCents(nonVoid.reduce((s, i) => s + i.amountPaid, 0)),
      totalOutstanding: roundCents(
        nonVoid.reduce((s, i) => s + i.balanceDue, 0)
      ),
      overdueCount: nonVoid.filter((i) => i.status === "OVERDUE").length,
      paidCount: nonVoid.filter((i) => i.status === "PAID").length,
    };

    return NextResponse.json({ invoices, summary });
  } catch (error) {
    return handleApiError(error);
  }
}
