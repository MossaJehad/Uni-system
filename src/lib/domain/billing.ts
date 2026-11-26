import type { InvoiceStatus } from "@/generated/prisma/client";

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface InvoiceItemLike {
  amount: number;
}

export interface PaymentLike {
  amount: number;
}

export interface ComputedInvoiceTotals {
  subtotal: number;
  discountTotal: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatus;
}

export function computeInvoiceTotals(params: {
  items: InvoiceItemLike[];
  payments: PaymentLike[];
  dueDate: Date;
  currentStatus?: InvoiceStatus;
  now?: Date;
}): ComputedInvoiceTotals {
  let subtotal = 0;
  let discountTotal = 0;

  for (const item of params.items) {
    if (item.amount >= 0) {
      subtotal += item.amount;
    } else {
      discountTotal += Math.abs(item.amount);
    }
  }

  subtotal = roundCents(subtotal);
  discountTotal = roundCents(discountTotal);
  const totalAmount = Math.max(0, roundCents(subtotal - discountTotal));
  const amountPaid = roundCents(
    params.payments.reduce((acc, p) => acc + p.amount, 0)
  );
  const balanceDue = Math.max(0, roundCents(totalAmount - amountPaid));

  let status: InvoiceStatus;
  if (params.currentStatus === "VOID") {
    status = "VOID";
  } else if (params.currentStatus === "DRAFT" && amountPaid === 0) {
    status = "DRAFT";
  } else if (balanceDue === 0 && (totalAmount > 0 || discountTotal > 0)) {
    status = "PAID";
  } else if (amountPaid > 0 && balanceDue > 0) {
    status = "PARTIALLY_PAID";
  } else if (
    balanceDue > 0 &&
    (params.now ?? new Date()).getTime() > params.dueDate.getTime()
  ) {
    status = "OVERDUE";
  } else {
    status = "ISSUED";
  }

  return {
    subtotal,
    discountTotal,
    totalAmount,
    amountPaid,
    balanceDue,
    status,
  };
}

export function validatePaymentAmount(
  amount: number,
  balanceDue: number,
  status: InvoiceStatus
): string | null {
  if (status === "VOID") {
    return "Cannot record a payment against a voided invoice.";
  }
  if (status === "PAID" || balanceDue <= 0) {
    return "This invoice is already paid in full.";
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return "Payment amount must be greater than $0.00.";
  }
  if (roundCents(amount) > roundCents(balanceDue)) {
    return `Payment amount ($${roundCents(amount).toFixed(2)}) exceeds the remaining balance ($${roundCents(balanceDue).toFixed(2)}).`;
  }
  return null;
}

export function formatCurrency(amount: number): string {
  const negative = amount < 0;
  const formatted = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return negative ? `-$${formatted}` : `$${formatted}`;
}
