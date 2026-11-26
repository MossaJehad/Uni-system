import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { roundCents, validatePaymentAmount } from "@/lib/domain/billing";
import { recalculateInvoice } from "@/lib/services/billing-sync";

const recordPaymentSchema = z.object({
  amount: z.number().positive(),
  method: z.enum([
    "BANK_TRANSFER",
    "CREDIT_CARD",
    "CHECK",
    "SCHOLARSHIP_DISBURSEMENT",
    "CASH",
  ]),
  reference: z.string().trim().max(120).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser(["ADMIN", "STUDENT"]);
    const { id } = await context.params;
    const data = recordPaymentSchema.parse(await request.json());

    const existing = await prisma.invoice.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new ApiError(404, "Invoice not found.");
    }

    if (user.role === "STUDENT" && existing.studentId !== user.studentProfileId) {
      throw new ApiError(
        403,
        "You can only make payments on your own tuition statements."
      );
    }

    const validationErr = validatePaymentAmount(
      data.amount,
      existing.balanceDue,
      existing.status
    );
    if (validationErr) {
      throw new ApiError(400, validationErr);
    }

    const paymentCount = await prisma.payment.count();
    const year = new Date().getFullYear();
    const receiptNumber = `RCP-${year}-${String(paymentCount + 101).padStart(4, "0")}-${Math.floor(100 + Math.random() * 900)}`;

    const payment = await prisma.payment.create({
      data: {
        receiptNumber,
        invoiceId: id,
        amount: roundCents(data.amount),
        method: data.method,
        reference: data.reference ?? null,
        recordedById: user.id,
      },
      include: {
        recordedBy: { select: { firstName: true, lastName: true } },
      },
    });

    const invoice = await recalculateInvoice(id);
    return NextResponse.json({ payment, invoice }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
