import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { roundCents } from "@/lib/domain/billing";
import { recalculateInvoice } from "@/lib/services/billing-sync";

const addItemSchema = z.object({
  type: z.enum(["TUITION", "FEE", "SCHOLARSHIP", "ADJUSTMENT"]),
  description: z.string().trim().min(2).max(200),
  quantity: z.number().positive().default(1),
  unitPrice: z.number(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id } = await context.params;
    const data = addItemSchema.parse(await request.json());

    const existing = await prisma.invoice.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, "Invoice not found.");
    }
    if (existing.status === "VOID") {
      throw new ApiError(400, "Cannot modify a voided invoice.");
    }

    // Scholarships are always negative credits; fees/tuition are positive
    let normalizedUnitPrice = roundCents(data.unitPrice);
    if (data.type === "SCHOLARSHIP" && normalizedUnitPrice > 0) {
      normalizedUnitPrice = -normalizedUnitPrice;
    }
    if ((data.type === "FEE" || data.type === "TUITION") && normalizedUnitPrice <= 0) {
      throw new ApiError(400, "Fees and tuition charges must have a positive amount.");
    }

    const amount = roundCents(data.quantity * normalizedUnitPrice);

    await prisma.invoiceItem.create({
      data: {
        invoiceId: id,
        type: data.type,
        description: data.description,
        quantity: data.quantity,
        unitPrice: normalizedUnitPrice,
        amount,
      },
    });

    const invoice = await recalculateInvoice(id);
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
