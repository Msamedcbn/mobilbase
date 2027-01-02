import { prisma } from "@/lib/prisma";
import { getSessionUser, getEffectiveTenantId } from "@/lib/auth";
import { fail, ok } from "@/lib/api-response";
import { getErrorMessage } from "@/lib/errors";
import { readLocalStore } from "@/lib/local-store";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { dateOnly, todayIso } from "@/lib/studio-date";
import { listInstallmentSales } from "@/lib/installment-sales";

export type CriticalStockAlert = {
  type: "CRITICAL_STOCK";
  id: string;
  name: string;
  sku: string;
  quantity: number;
  minThreshold: number;
};

export type OverdueInstallmentAlert = {
  type: "OVERDUE_INSTALLMENT";
  id: string;
  saleTransactionNo: string;
  customerName: string | null;
  installmentNo: number;
  amount: number;
  dueDate: string;
};

export type OverdueCreditAlert = {
  type: "OVERDUE_CREDIT";
  id: string;
  customerId: string;
  customerName: string;
  balance: number;
  dueDate: string;
};

export type AlertsResponse = {
  criticalStock: CriticalStockAlert[];
  overdueInstallments: OverdueInstallmentAlert[];
  overdueCredit: OverdueCreditAlert[];
};

// Aggregates the handful of "you should look at this" conditions that used to
// require opening three different screens to notice: stock that's about to
// run out, installment payments past their due date, and veresiye customers
// whose overdue balance hasn't been collected.
export async function GET() {
  const user = getSessionUser();
  if (!user) return fail("Oturum bulunamadı", "UNAUTHORIZED", 401);
  const tenantId = await getEffectiveTenantId(user);

  try {
    const today = todayIso();
    // Vade günü henüz geçmiş sayılmaz; gecikme ertesi gün başlar.
    const isOverdue = (dueDate: unknown) => Boolean(dueDate) && dateOnly(dueDate) < today;
    const store = isDbDisabledMode() ? await readLocalStore() : null;

    const stockItems = store
      ? store.stockItems.filter(
          (s) => (s.tenantId ?? null) === tenantId && !s.isCatalog && (s.minThreshold ?? 0) > 0,
        )
      : await prisma.stockItem.findMany({
          where: { tenantId, isCatalog: false, isActive: true, minThreshold: { gt: 0 } },
          select: { id: true, name: true, sku: true, quantity: true, minThreshold: true },
        });
    const criticalStock: CriticalStockAlert[] = stockItems
      .filter((s) => s.quantity <= s.minThreshold)
      .map((s) => ({ type: "CRITICAL_STOCK", id: s.id, name: s.name, sku: s.sku, quantity: s.quantity, minThreshold: s.minThreshold }));

    // Same source as app/api/installments/route.ts, so the two screens never
    // disagree about what's overdue.
    const installmentSales = store ? store.installmentSales || [] : await listInstallmentSales(tenantId);
    const installmentCustomers = store
      ? store.customers
      : await prisma.customer.findMany({
          where: { tenantId, id: { in: installmentSales.flatMap((s) => (s.customerId ? [s.customerId] : [])) } },
          select: { id: true, fullName: true },
        });
    const overdueInstallments: OverdueInstallmentAlert[] = [];
    for (const sale of installmentSales) {
      if (sale.tenantId !== tenantId) continue;
      const customer = sale.customerId ? installmentCustomers.find((c) => c.id === sale.customerId) : null;
      for (const inst of sale.installments || []) {
        if (inst.status === "UNPAID" && isOverdue(inst.dueDate)) {
          overdueInstallments.push({
            type: "OVERDUE_INSTALLMENT",
            id: inst.id,
            saleTransactionNo: sale.transactionNo,
            customerName: customer?.fullName ?? null,
            installmentNo: inst.installmentNo,
            amount: inst.amount,
            dueDate: inst.dueDate,
          });
        }
      }
    }
    overdueInstallments.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

    // A customer's overdue veresiye balance: any DEBIT entry past its due date,
    // rolled up to the customer's current net balance (DEBIT - CREDIT) so a
    // since-paid entry doesn't still show as owing.
    const shopCustomers = new Map((store?.customers ?? []).filter((c) => (c.tenantId ?? null) === tenantId).map((c) => [c.id, c.fullName]));
    const entries = store
      ? (store.accountEntries ?? [])
          .filter((e) => shopCustomers.has(e.customerId))
          .map((e) => ({ ...e, customer: { fullName: shopCustomers.get(e.customerId)! } }))
      : await prisma.accountEntry.findMany({
          where: { customer: { tenantId, accountEntries: { some: { type: "DEBIT", dueDate: { lt: new Date() } } } } },
          select: { customerId: true, type: true, amount: true, dueDate: true, customer: { select: { fullName: true } } },
        });
    const accounts = new Map<string, { name: string; balance: number; dueDate: string | null }>();
    for (const entry of entries) {
      const account = accounts.get(entry.customerId) ?? { name: entry.customer.fullName, balance: 0, dueDate: null };
      account.balance += entry.type === "DEBIT" ? Number(entry.amount) : -Number(entry.amount);
      if (entry.type === "DEBIT" && isOverdue(entry.dueDate)) {
        const due = dateOnly(entry.dueDate);
        if (!account.dueDate || due < account.dueDate) account.dueDate = due;
      }
      accounts.set(entry.customerId, account);
    }

    const overdueCredit: OverdueCreditAlert[] = [];
    for (const [customerId, account] of accounts) {
      if (!account.dueDate || account.balance <= 0) continue;
      overdueCredit.push({
        type: "OVERDUE_CREDIT",
        id: customerId,
        customerId,
        customerName: account.name,
        balance: account.balance,
        dueDate: account.dueDate,
      });
    }
    overdueCredit.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

    const response: AlertsResponse = { criticalStock, overdueInstallments, overdueCredit };
    return ok(response);
  } catch (error) {
    return fail(getErrorMessage(error), "INTERNAL", 500);
  }
}
