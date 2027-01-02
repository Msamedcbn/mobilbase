import { countsInReports } from "@/lib/shop-profit";
import { addDays, addMonths, todayIso } from "@/lib/studio-date";

export type MetricPeriod = "day" | "week" | "month";

type When = string | Date;
type Money = { type: string; createdAt: When };
export type ShopRecords = {
  transactions: Array<Money & { totalAmount: unknown; note?: string | null }>;
  entries: Array<Money & { amount: unknown }>;
  repairs: Array<{ status: string; count: number }>;
  categories: Array<{ category: string; count: number }>;
  customerCount: number;
  debitTotal: number;
  creditTotal: number;
};

const HOUR = 3_600_000;
const CLOSED_REPAIRS = ["DELIVERED", "CANCELED"];

/** Türkiye 2016'dan beri yıl boyu UTC+3 kullanıyor. */
export const dayStart = (isoDay: string) => new Date(`${isoDay}T00:00:00+03:00`);
const dayOf = (value: When) => todayIso(new Date(value));

export function greetingFor(now = new Date()): string {
  const hour = new Date(now.getTime() + 3 * HOUR).getUTCHours();
  if (hour < 6) return "İyi geceler";
  if (hour < 12) return "Günaydın";
  return hour < 18 ? "İyi günler" : "İyi akşamlar";
}

/** Önceki dönem, bu dönemin şu ana kadar geçen kısmıyla aynı uzunluktadır. */
export function periodRange(period: MetricPeriod, now = new Date()) {
  const today = todayIso(now);
  const first = period === "day" ? today : period === "week" ? addDays(today, -6) : `${today.slice(0, 7)}-01`;
  const before = period === "day" ? addDays(first, -1) : period === "week" ? addDays(first, -7) : addMonths(first, -1);
  const from = dayStart(first);
  const previousFrom = dayStart(before);
  const elapsed = now.getTime() - from.getTime();
  return { from, previousFrom, previousTo: new Date(Math.min(previousFrom.getTime() + elapsed, from.getTime())) };
}

/** Yüzde değişim; karşılaştıracak bir önceki tutar yoksa null. */
export function changeFrom(current: number, previous: number): number | null {
  return previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100;
}

export function daySeries(transactions: ShopRecords["transactions"], entries: ShopRecords["entries"], now = new Date()) {
  const today = todayIso(now);
  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDays(today, i - 6), income: 0, collected: 0 }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const t of transactions) {
    const day = t.type === "INCOME" ? byDate.get(dayOf(t.createdAt)) : undefined;
    if (day) day.income += Number(t.totalAmount);
  }
  for (const e of entries) {
    const day = e.type === "CREDIT" ? byDate.get(dayOf(e.createdAt)) : undefined;
    if (day) day.collected += Number(e.amount);
  }
  return days;
}

export function monthSeries(transactions: ShopRecords["transactions"], now = new Date()) {
  const first = `${todayIso(now).slice(0, 7)}-01`;
  const months = Array.from({ length: 6 }, (_, i) => ({ month: addMonths(first, i - 5).slice(0, 7), income: 0, expense: 0, net: 0 }));
  const byMonth = new Map(months.map((m) => [m.month, m]));
  for (const t of transactions) {
    const month = byMonth.get(dayOf(t.createdAt).slice(0, 7));
    if (!month) continue;
    if (t.type === "INCOME") month.income += Number(t.totalAmount);
    else if (t.type === "EXPENSE") month.expense += Number(t.totalAmount);
    month.net = month.income - month.expense;
  }
  return months;
}

export function categoryShares(rows: ShopRecords["categories"], limit = 5) {
  const sorted = [...rows].filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  const rest = sorted.slice(limit).reduce((sum, r) => sum + r.count, 0);
  return rest > 0 ? [...sorted.slice(0, limit), { category: "Diğer", count: rest }] : sorted;
}

export function buildShopOverview(all: ShopRecords, period: MetricPeriod, now = new Date()) {
  const records = { ...all, transactions: all.transactions.filter((t) => countsInReports(t.note)) };
  const { from, previousFrom, previousTo } = periodRange(period, now);
  const total = <T extends Money>(rows: T[], type: string, amount: (row: T) => unknown, start: Date, end?: Date) =>
    rows.reduce((sum, row) => {
      const at = new Date(row.createdAt);
      return row.type === type && at >= start && (!end || at < end) ? sum + Number(amount(row)) : sum;
    }, 0);
  const figures = (start: Date, end?: Date) => {
    const income = total(records.transactions, "INCOME", (t) => t.totalAmount, start, end);
    const expense = total(records.transactions, "EXPENSE", (t) => t.totalAmount, start, end);
    return { income, expense, net: income - expense, collected: total(records.entries, "CREDIT", (e) => e.amount, start, end) };
  };
  const current = figures(from);
  const previous = figures(previousFrom, previousTo);
  const repairCount = (status: string) => records.repairs.find((r) => r.status === status)?.count ?? 0;
  const receivable = records.debitTotal - records.creditTotal;
  const ready = repairCount("READY");
  const waiting = repairCount("WAITING_PART");
  const todos: Array<{ text: string; href: string }> = [];
  if (ready) todos.push({ text: `${ready} cihaz teslime hazır`, href: "/tamir-takip" });
  if (waiting) todos.push({ text: `${waiting} cihaz parça bekliyor`, href: "/tamir-takip" });
  if (receivable > 0) todos.push({ text: `${receivable.toLocaleString("tr-TR")} TL açık veresiye`, href: "/musteriler-veresiye" });

  return {
    ...current,
    changes: {
      income: changeFrom(current.income, previous.income),
      expense: changeFrom(current.expense, previous.expense),
      net: changeFrom(current.net, previous.net),
      collected: changeFrom(current.collected, previous.collected),
    },
    days: daySeries(records.transactions, records.entries, now),
    months: monthSeries(records.transactions, now),
    categories: categoryShares(records.categories),
    customerCount: records.customerCount,
    openRepairs: records.repairs.filter((r) => !CLOSED_REPAIRS.includes(r.status)).reduce((sum, r) => sum + r.count, 0),
    receivable,
    todos,
    hasActivity: records.transactions.length > 0 || records.entries.length > 0 || records.repairs.some((r) => r.count > 0),
  };
}
export type ShopOverview = ReturnType<typeof buildShopOverview>;
