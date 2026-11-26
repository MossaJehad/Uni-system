"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Divider,
  Drawer,
  Group,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCreditCard,
  IconEye,
  IconPlus,
  IconRefresh,
  IconTrash,
} from "@tabler/icons-react";
import type { Role } from "@/generated/prisma/client";
import { apiFetch } from "@/lib/client-api";
import { formatCurrency } from "@/lib/domain/billing";

interface SemesterOpt {
  id: string;
  name: string;
  isCurrent: boolean;
}

interface InvoiceItemRow {
  id: string;
  type: "TUITION" | "FEE" | "SCHOLARSHIP" | "ADJUSTMENT";
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

interface PaymentRow {
  id: string;
  receiptNumber: string;
  amount: number;
  method: string;
  reference: string | null;
  paidAt: string;
  recordedBy: { firstName: string; lastName: string };
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  status: string;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  discountTotal: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  student: {
    id: string;
    studentNumber: string;
    user: { firstName: string; lastName: string; email: string };
    department: { code: string; name: string };
  };
  semester: { id: string; code: string; name: string };
  items: InvoiceItemRow[];
  payments: PaymentRow[];
}

interface BillingResponse {
  invoices: InvoiceRow[];
  summary: {
    count: number;
    totalBilled: number;
    totalScholarships: number;
    totalCollected: number;
    totalOutstanding: number;
    overdueCount: number;
    paidCount: number;
  };
}

function invoiceStatusColor(status: string): string {
  if (status === "PAID") return "teal";
  if (status === "OVERDUE") return "red";
  if (status === "PARTIALLY_PAID") return "yellow";
  if (status === "VOID") return "gray";
  return "oxford";
}

export function BillingClient({ role }: { role: Role }) {
  const isAdmin = role === "ADMIN";
  const [semesters, setSemesters] = useState<SemesterOpt[]>([]);
  const [semesterFilter, setSemesterFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [data, setData] = useState<BillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Active Invoice Detail Drawer
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);

  // Payment Form inside Drawer
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<string>("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");
  const [submittingPay, setSubmittingPay] = useState(false);

  // Add Item Form (Admin only) inside Drawer
  const [itemType, setItemType] = useState<string>("SCHOLARSHIP");
  const [itemDesc, setItemDesc] = useState("");
  const [itemUnitPrice, setItemUnitPrice] = useState<number>(500);
  const [submittingItem, setSubmittingItem] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ semesters: SemesterOpt[] }>("/api/semesters")
      .then((res) => {
        if (!active) return;
        setSemesters(res.semesters);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (semesterFilter) qs.set("semesterId", semesterFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await apiFetch<BillingResponse>(
        `/api/invoices${qs.toString() ? `?${qs.toString()}` : ""}`
      );
      setData(res);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Billing load failed",
        message: err instanceof Error ? err.message : "Could not load invoices.",
      });
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, statusFilter]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const activeInvoice =
    data?.invoices.find((i) => i.id === activeInvoiceId) ?? null;

  function openInvoiceDrawer(inv: InvoiceRow) {
    setActiveInvoiceId(inv.id);
    setPayAmount(inv.balanceDue);
    setPayMethod(isAdmin ? "BANK_TRANSFER" : "CREDIT_CARD");
    setPayRef("");
    setItemDesc("");
    setItemUnitPrice(500);
  }

  async function syncTermInvoices() {
    const targetSem =
      semesterFilter ??
      semesters.find((s) => s.isCurrent)?.id ??
      semesters[0]?.id;
    if (!targetSem) return;
    setSyncing(true);
    try {
      const res = await apiFetch<{ syncedCount: number }>("/api/invoices/sync", {
        method: "POST",
        body: JSON.stringify({ semesterId: targetSem }),
      });
      notifications.show({
        color: "teal",
        title: "Invoices synchronized",
        message: `Recalculated ${res.syncedCount} student tuition statement(s) from current credit loads.`,
      });
      await loadBilling();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Sync failed",
        message: err instanceof Error ? err.message : "Could not sync billing.",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handlePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeInvoice) return;
    setSubmittingPay(true);
    try {
      const res = await apiFetch<{ payment: { receiptNumber: string } }>(
        `/api/invoices/${activeInvoice.id}/payments`,
        {
          method: "POST",
          body: JSON.stringify({
            amount: Number(payAmount),
            method: payMethod,
            reference: payRef || null,
          }),
        }
      );
      notifications.show({
        color: "teal",
        title: "Payment recorded",
        message: `Receipt ${res.payment.receiptNumber} issued for ${formatCurrency(Number(payAmount))}.`,
      });
      setPayRef("");
      await loadBilling();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Payment declined",
        message: err instanceof Error ? err.message : "Could not record payment.",
      });
    } finally {
      setSubmittingPay(false);
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeInvoice) return;
    setSubmittingItem(true);
    try {
      await apiFetch(`/api/invoices/${activeInvoice.id}/items`, {
        method: "POST",
        body: JSON.stringify({
          type: itemType,
          description: itemDesc,
          quantity: 1,
          unitPrice: Number(itemUnitPrice),
        }),
      });
      notifications.show({
        color: "teal",
        title: "Statement updated",
        message: "Line item added and balance recalculated.",
      });
      setItemDesc("");
      await loadBilling();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Cannot add line item",
        message: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setSubmittingItem(false);
    }
  }

  async function handleDeleteItem(invoiceId: string, itemId: string) {
    try {
      await apiFetch(`/api/invoices/${invoiceId}/items/${itemId}`, {
        method: "DELETE",
      });
      notifications.show({
        color: "oxford",
        title: "Line item removed",
        message: "Invoice balance recalculated.",
      });
      await loadBilling();
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Remove failed",
        message: err instanceof Error ? err.message : "Could not remove item.",
      });
    }
  }

  if (loading && !data) {
    return (
      <Stack gap="md">
        <Skeleton height={34} width={280} />
        <Skeleton height={92} />
        <Skeleton height={320} />
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={1}>Tuition, Financial Aid & Payments</Title>
          <Text size="sm" c="dimmed" mt={2}>
            {isAdmin
              ? "Student billing ledger, scholarships, fee adjustments, and payment receipts"
              : "Your itemized semester tuition statements, scholarships, and payment receipts"}
          </Text>
        </div>
        {isAdmin && (
          <Button
            size="sm"
            variant="default"
            loading={syncing}
            leftSection={<IconRefresh size={15} />}
            onClick={syncTermInvoices}
          >
            Sync Term Tuition
          </Button>
        )}
      </Group>

      {data && (
        <Paper p="md">
          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
            <Stack gap={2}>
              <Text size="xs" c="dimmed" fw={500}>
                Net Billed Tuition
              </Text>
              <Text size="xl" fw={700} className="mono-code">
                {formatCurrency(data.summary.totalBilled)}
              </Text>
              <Text size="xs" c="dimmed">
                Across {data.summary.count} statement(s)
              </Text>
            </Stack>
            <Stack gap={2}>
              <Text size="xs" c="dimmed" fw={500}>
                Scholarships & Aid
              </Text>
              <Text size="xl" fw={700} className="mono-code" c="oxford.8">
                {formatCurrency(data.summary.totalScholarships)}
              </Text>
              <Text size="xs" c="dimmed">
                Applied credits
              </Text>
            </Stack>
            <Stack gap={2}>
              <Text size="xs" c="dimmed" fw={500}>
                Total Paid
              </Text>
              <Text size="xl" fw={700} className="mono-code" c="teal.8">
                {formatCurrency(data.summary.totalCollected)}
              </Text>
              <Text size="xs" c="dimmed">
                {data.summary.paidCount} paid in full
              </Text>
            </Stack>
            <Stack gap={2}>
              <Text size="xs" c="dimmed" fw={500}>
                Balance Due
              </Text>
              <Text
                size="xl"
                fw={700}
                className="mono-code"
                c={data.summary.overdueCount > 0 ? "red.7" : "dark.9"}
              >
                {formatCurrency(data.summary.totalOutstanding)}
              </Text>
              <Text size="xs" c="dimmed">
                {data.summary.overdueCount} overdue
              </Text>
            </Stack>
          </SimpleGrid>
        </Paper>
      )}

      {isAdmin && (
        <Group gap="sm" wrap="wrap">
          <Select
            placeholder="All terms"
            clearable
            value={semesterFilter}
            onChange={setSemesterFilter}
            data={semesters.map((s) => ({ value: s.id, label: s.name }))}
            w={200}
          />
          <Select
            placeholder="All statuses"
            clearable
            value={statusFilter}
            onChange={setStatusFilter}
            data={[
              { value: "ISSUED", label: "Issued" },
              { value: "PARTIALLY_PAID", label: "Partially Paid" },
              { value: "PAID", label: "Paid" },
              { value: "OVERDUE", label: "Overdue" },
            ]}
            w={190}
          />
        </Group>
      )}

      {!data || data.invoices.length === 0 ? (
        <Alert color="blue" variant="light" title="No tuition statements found">
          No billing statements match your current filter.
        </Alert>
      ) : (
        <Paper p={0} style={{ overflowX: "auto" }}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Statement #</Table.Th>
                {isAdmin && <Table.Th>Student</Table.Th>}
                <Table.Th>Term & Due Date</Table.Th>
                <Table.Th ta="right">Total</Table.Th>
                <Table.Th ta="right">Paid</Table.Th>
                <Table.Th ta="right">Balance</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th ta="right">Actions</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.invoices.map((inv) => (
                <Table.Tr key={inv.id}>
                  <Table.Td className="mono-code" fw={600}>
                    {inv.invoiceNumber}
                  </Table.Td>
                  {isAdmin && (
                    <Table.Td>
                      <Text size="sm" fw={600}>
                        {inv.student.user.firstName} {inv.student.user.lastName}
                      </Text>
                      <Text size="xs" c="dimmed" className="mono-code">
                        {inv.student.studentNumber} · {inv.student.department.code}
                      </Text>
                    </Table.Td>
                  )}
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {inv.semester.name}
                    </Text>
                    <Text size="xs" c="dimmed" className="mono-code">
                      Due {inv.dueDate.slice(0, 10)}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right" className="mono-code">
                    {formatCurrency(inv.totalAmount)}
                  </Table.Td>
                  <Table.Td ta="right" className="mono-code" c="teal.8">
                    {formatCurrency(inv.amountPaid)}
                  </Table.Td>
                  <Table.Td
                    ta="right"
                    className="mono-code"
                    fw={700}
                    c={inv.balanceDue > 0 ? "dark.9" : "teal.8"}
                  >
                    {formatCurrency(inv.balanceDue)}
                  </Table.Td>
                  <Table.Td>
                    <Badge color={invoiceStatusColor(inv.status)}>
                      {inv.status.replaceAll("_", " ")}
                    </Badge>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Button
                      size="xs"
                      variant={inv.balanceDue > 0 ? "filled" : "default"}
                      leftSection={
                        inv.balanceDue > 0 ? (
                          <IconCreditCard size={14} />
                        ) : (
                          <IconEye size={14} />
                        )
                      }
                      onClick={() => openInvoiceDrawer(inv)}
                    >
                      {inv.balanceDue > 0 ? "Statement / Pay" : "Inspect"}
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>
      )}

      {/* Statement Detail, Line Items, & Payment Drawer */}
      <Drawer
        opened={activeInvoice !== null}
        onClose={() => setActiveInvoiceId(null)}
        title={
          activeInvoice
            ? `Statement ${activeInvoice.invoiceNumber}`
            : "Tuition Statement"
        }
        size="lg"
      >
        {activeInvoice && (
          <Stack gap="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fw={600}>
                  {activeInvoice.student.user.firstName}{" "}
                  {activeInvoice.student.user.lastName}
                </Text>
                <Text size="xs" c="dimmed" className="mono-code">
                  {activeInvoice.student.studentNumber} ·{" "}
                  {activeInvoice.semester.name} · Due{" "}
                  {activeInvoice.dueDate.slice(0, 10)}
                </Text>
              </div>
              <Badge
                size="md"
                color={invoiceStatusColor(activeInvoice.status)}
              >
                {activeInvoice.status.replaceAll("_", " ")}
              </Badge>
            </Group>

            {/* Line Items */}
            <div>
              <Title order={4} mb="xs">
                Itemized Charges & Financial Aid
              </Title>
              <Table withTableBorder>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Description</Table.Th>
                    <Table.Th>Type</Table.Th>
                    <Table.Th ta="right">Amount</Table.Th>
                    {isAdmin && <Table.Th w={42} />}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {activeInvoice.items.map((item) => (
                    <Table.Tr key={item.id}>
                      <Table.Td>{item.description}</Table.Td>
                      <Table.Td>
                        <Badge
                          size="xs"
                          color={item.type === "SCHOLARSHIP" ? "teal" : "gray"}
                        >
                          {item.type}
                        </Badge>
                      </Table.Td>
                      <Table.Td
                        ta="right"
                        className="mono-code"
                        fw={500}
                        c={item.amount < 0 ? "teal.8" : "dark.9"}
                      >
                        {formatCurrency(item.amount)}
                      </Table.Td>
                      {isAdmin && (
                        <Table.Td>
                          <Tooltip label="Remove item">
                            <ActionIcon
                              size="xs"
                              color="red"
                              variant="subtle"
                              onClick={() =>
                                handleDeleteItem(activeInvoice.id, item.id)
                              }
                              aria-label="Remove item"
                            >
                              <IconTrash size={13} />
                            </ActionIcon>
                          </Tooltip>
                        </Table.Td>
                      )}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>

              <Stack gap={4} mt="sm" px="xs">
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">
                    Gross Charges
                  </Text>
                  <Text size="xs" className="mono-code">
                    {formatCurrency(activeInvoice.subtotal)}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">
                    Scholarships & Adjustments
                  </Text>
                  <Text size="xs" className="mono-code" c="teal.8">
                    -{formatCurrency(activeInvoice.discountTotal)}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" fw={600}>
                    Net Statement Total
                  </Text>
                  <Text size="sm" fw={600} className="mono-code">
                    {formatCurrency(activeInvoice.totalAmount)}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" fw={700} c="oxford.9">
                    Remaining Balance Due
                  </Text>
                  <Text size="sm" fw={700} className="mono-code" c="oxford.9">
                    {formatCurrency(activeInvoice.balanceDue)}
                  </Text>
                </Group>
              </Stack>
            </div>

            {/* Admin Add Scholarship / Fee */}
            {isAdmin && (
              <>
                <Divider />
                <form onSubmit={handleAddItem}>
                  <Stack gap="xs">
                    <Title order={4}>Add Scholarship, Fee, or Adjustment</Title>
                    <Group grow>
                      <Select
                        label="Category"
                        size="xs"
                        value={itemType}
                        onChange={(v) => setItemType(v ?? "SCHOLARSHIP")}
                        data={[
                          { value: "SCHOLARSHIP", label: "Scholarship / Grant (Credit)" },
                          { value: "FEE", label: "Additional Fee (Charge)" },
                          { value: "ADJUSTMENT", label: "Manual Adjustment (+/-)" },
                        ]}
                      />
                      <NumberInput
                        label="Amount (USD)"
                        size="xs"
                        prefix="$"
                        value={itemUnitPrice}
                        onChange={(v) => setItemUnitPrice(Number(v) || 0)}
                        required
                      />
                    </Group>
                    <TextInput
                      label="Description"
                      size="xs"
                      placeholder="Departmental Research Fellowship"
                      value={itemDesc}
                      onChange={(e) => setItemDesc(e.currentTarget.value)}
                      required
                    />
                    <Group justify="flex-end">
                      <Button
                        type="submit"
                        size="xs"
                        variant="default"
                        loading={submittingItem}
                        leftSection={<IconPlus size={14} />}
                      >
                        Apply Line Item
                      </Button>
                    </Group>
                  </Stack>
                </form>
              </>
            )}

            {/* Payment Form */}
            {activeInvoice.balanceDue > 0 && (
              <>
                <Divider />
                <form onSubmit={handlePayment}>
                  <Stack gap="xs">
                    <Title order={4}>
                      {isAdmin ? "Record Payment" : "Make Tuition Payment"}
                    </Title>
                    <Group grow>
                      <NumberInput
                        label="Payment Amount (USD)"
                        size="xs"
                        prefix="$"
                        min={0.01}
                        max={activeInvoice.balanceDue}
                        decimalScale={2}
                        value={payAmount}
                        onChange={(v) => setPayAmount(Number(v) || 0)}
                        required
                      />
                      <Select
                        label="Payment Method"
                        size="xs"
                        value={payMethod}
                        onChange={(v) => setPayMethod(v ?? "CREDIT_CARD")}
                        data={[
                          { value: "BANK_TRANSFER", label: "ACH / Bank Transfer" },
                          { value: "CREDIT_CARD", label: "Credit / Debit Card" },
                          { value: "CHECK", label: "Certified Check" },
                          ...(isAdmin
                            ? [
                                {
                                  value: "SCHOLARSHIP_DISBURSEMENT",
                                  label: "External Scholarship Disbursement",
                                },
                                { value: "CASH", label: "Bursar Cash" },
                              ]
                            : []),
                        ]}
                      />
                    </Group>
                    <TextInput
                      label="Reference / Transaction Note (Optional)"
                      size="xs"
                      placeholder="Wire ref or confirmation #"
                      value={payRef}
                      onChange={(e) => setPayRef(e.currentTarget.value)}
                    />
                    <Group justify="flex-end">
                      <Button
                        type="submit"
                        size="sm"
                        loading={submittingPay}
                        leftSection={<IconCreditCard size={15} />}
                      >
                        Submit Payment ({formatCurrency(Number(payAmount) || 0)})
                      </Button>
                    </Group>
                  </Stack>
                </form>
              </>
            )}

            {/* Payment Receipts */}
            <Divider />
            <div>
              <Title order={4} mb="xs">
                Payment History & Receipts ({activeInvoice.payments.length})
              </Title>
              {activeInvoice.payments.length === 0 ? (
                <Text size="xs" c="dimmed">
                  No payments recorded on this statement yet.
                </Text>
              ) : (
                <Table withTableBorder>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Receipt #</Table.Th>
                      <Table.Th>Date</Table.Th>
                      <Table.Th>Method</Table.Th>
                      <Table.Th ta="right">Amount</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {activeInvoice.payments.map((p) => (
                      <Table.Tr key={p.id}>
                        <Table.Td className="mono-code" fw={600}>
                          {p.receiptNumber}
                        </Table.Td>
                        <Table.Td className="mono-code">
                          {p.paidAt.slice(0, 10)}
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs">
                            {p.method.replaceAll("_", " ")}
                          </Text>
                          {p.reference && (
                            <Text size="xs" c="dimmed" className="mono-code">
                              {p.reference}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td
                          ta="right"
                          className="mono-code"
                          fw={600}
                          c="teal.8"
                        >
                          {formatCurrency(p.amount)}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </div>
          </Stack>
        )}
      </Drawer>
    </Stack>
  );
}
