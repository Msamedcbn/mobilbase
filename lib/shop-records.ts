import { readLocalStore } from "@/lib/local-store";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { buildShopOverview, dayStart, monthSeries, periodRange, type MetricPeriod, type ShopRecords } from "@/lib/shop-overview";

const sumOf = (rows: Array<{ type: string; amount: unknown }>, type: string) =>
  rows.reduce((sum, row) => (row.type === type ? sum + Number(row.amount) : sum), 0);

function countBy<T>(rows: T[], key: (row: T) => string) {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return [...counts.entries()];
}

async function localRecords(tenantId: string | null): Promise<ShopRecords> {
  const store = await readLocalStore();
  const customerIds = new Set(store.customers.filter((c) => (c.tenantId ?? null) === tenantId).map((c) => c.id));
  const deviceIds = new Set(store.devices.filter((d) => customerIds.has(d.customerId)).map((d) => d.id));
  const entries = (store.accountEntries ?? []).filter((e) => customerIds.has(e.customerId));
  const repairs = (store.repairs ?? []).filter((r) => deviceIds.has(r.deviceId));
  const stock = (store.stockItems ?? []).filter((s) => (s.tenantId ?? null) === tenantId);
  return {
    transactions: (store.transactions ?? []).filter((t) => (t.tenantId ?? null) === tenantId),
    entries,
    repairs: countBy(repairs, (r) => r.status).map(([status, count]) => ({ status, count })),
    categories: countBy(stock, (s) => s.category || "Diğer").map(([category, count]) => ({ category, count })),
    customerCount: customerIds.size,
    debitTotal: sumOf(entries, "DEBIT"),
    creditTotal: sumOf(entries, "CREDIT"),
  };
}

async function databaseRecords(tenantId: string | null, period: MetricPeriod, now: Date): Promise<ShopRecords> {
  const since = dayStart(`${monthSeries([], now)[0].month}-01`);
  const { previousFrom } = periodRange(period, now);
  const weekStart = periodRange("week", now).from;
  const [transactions, entries, repairs, categories, customerCount, balances] = await Promise.all([
    prisma.transaction.findMany({
      where: { tenantId, createdAt: { gte: since } },
      select: { type: true, totalAmount: true, createdAt: true, note: true },
    }),
    prisma.accountEntry.findMany({
      where: { customer: { tenantId }, type: "CREDIT", createdAt: { gte: previousFrom < weekStart ? previousFrom : weekStart } },
      select: { type: true, amount: true, createdAt: true },
    }),
    prisma.repairRecord.groupBy({ by: ["status"], where: { device: { customer: { tenantId } } }, _count: { id: true } }),
    prisma.product.groupBy({ by: ["category"], where: { tenantId, isActive: true }, _count: { id: true } }),
    prisma.customer.count({ where: { tenantId } }),
    prisma.accountEntry.groupBy({ by: ["type"], where: { customer: { tenantId } }, _sum: { amount: true } }),
  ]);
  const totals = balances.map((b) => ({ type: b.type, amount: b._sum.amount ?? 0 }));
  return {
    transactions,
    entries,
    repairs: repairs.map((r) => ({ status: r.status, count: r._count.id })),
    categories: categories.map((c) => ({ category: c.category || "Diğer", count: c._count.id })),
    customerCount,
    debitTotal: sumOf(totals, "DEBIT"),
    creditTotal: sumOf(totals, "CREDIT"),
  };
}

export async function getShopOverview(tenantId: string | null, period: MetricPeriod, now = new Date()) {
  const records = isDbDisabledMode() ? await localRecords(tenantId) : await databaseRecords(tenantId, period, now);
  return buildShopOverview(records, period, now);
}

export async function getStockQuantity(tenantId: string | null): Promise<number> {
  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    return (store.stockItems ?? []).filter((s) => (s.tenantId ?? null) === tenantId).reduce((sum, s) => sum + Number(s.quantity || 0), 0);
  }
  const total = await prisma.stockItem.aggregate({ where: { tenantId }, _sum: { quantity: true } });
  return Number(total._sum.quantity ?? 0);
}

/** Mağazanın ikinci el alımları; başka mağazanın kaydı asla dönmez. */
export async function listBuybackDeals(tenantId: string | null, take = 50) {
  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    const customers = new Map(store.customers.filter((c) => (c.tenantId ?? null) === tenantId).map((c) => [c.id, c]));
    return store.buybacks
      .filter((deal) => customers.has(deal.customerId))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .slice(0, take)
      .map((deal) => ({
        ...deal,
        customer: customers.get(deal.customerId) ?? null,
        device: store.devices.find((d) => d.id === deal.deviceId) ?? null,
      }));
  }
  return prisma.buybackDeal.findMany({
    where: { customer: { tenantId } },
    orderBy: { createdAt: "desc" },
    include: { customer: true, device: true },
    take,
  });
}
