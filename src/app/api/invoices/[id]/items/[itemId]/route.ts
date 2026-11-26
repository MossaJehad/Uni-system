import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, handleApiError, requireApiUser } from "@/lib/api-utils";
import { recalculateInvoice } from "@/lib/services/billing-sync";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    await requireApiUser(["ADMIN"]);
    const { id, itemId } = await context.params;

    const item = await prisma.invoiceItem.findUnique({
      where: { id: itemId },
    });
    if (!item || item.invoiceId !== id) {
      throw new ApiError(404, "Invoice line item not found.");
    }

    await prisma.invoiceItem.delete({ where: { id: itemId } });
    const invoice = await recalculateInvoice(id);
    return NextResponse.json({ invoice });
  } catch (error) {
    return handleApiError(error);
  }
}
