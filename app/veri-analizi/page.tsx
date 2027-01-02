import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { readLocalStore } from "@/lib/local-store";
import { getSessionUser, getEffectiveTenantId } from "@/lib/auth";
import { VeriAnaliziFilters } from "@/components/veri-analizi-filters";
import { DownloadCsvButton } from "@/components/export-csv-button";
import { rowsToCsv } from "@/lib/csv-export";
import { dayStart } from "@/lib/shop-overview";
import { countsInReports, profitSummary } from "@/lib/shop-profit";
import { addDays, dateOnly, todayIso } from "@/lib/studio-date";

type Period = "day" | "week" | "month" | "all";

const PAYMENT_LABELS: Record<string, string> = {
  CASH: "Nakit",
  CREDIT_CARD: "Kredi kartı",
  INSTALLMENT: "Taksit",
  ON_ACCOUNT: "Veresiye",
  BANK_TRANSFER: "Havale/EFT",
};

type Row = {
  id: string;
  transactionNo: string;
  type: "INCOME" | "EXPENSE";
  paymentMethod: string;
  totalAmount: number;
  note: string | null;
  createdAt: Date;
  branchId: string | null;
  branchName: string | null;
  customerName: string | null;
  staffUserId: string | null;
  staffName: string | null;
};

type SoldItemRow = {
  id: string;
  createdAt: Date;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  estCost: number;
  paymentMethod: string;
  staffName: string | null;
};

type PurchaseRow = {
  id: string;
  purchaseDate: Date;
  name: string;
  sku: string;
  quantity: number;
  purchasePrice: number;
  totalCost: number;
};

type Financials = {
  rows: Row[];
  soldItemRows: SoldItemRow[];
  purchaseRows: PurchaseRow[];
  dbUnavailable: boolean;
  totalIncome: number;
  totalExpense: number;
  totalSoldRevenue: number;
  totalEstCost: number;
  grossProfit: number;
  totalPurchaseCost: number;
  branchBreakdown: { name: string; total: number; count: number }[];
  unassignedIncome: number;
  staffBreakdown: { name: string; total: number; count: number }[];
  unassignedStaffIncome: number;
  cardIncome: number;
};

// Shared by the primary window and (optionally) the comparison window, so the
// two always agree on exactly how each number is derived.
async function loadFinancials(tenantId: string | null, periodStart: Date | null, periodEnd: Date | null): Promise<Financials> {
  const dateWhere = periodStart ? { gte: periodStart, ...(periodEnd ? { lte: periodEnd } : {}) } : undefined;

  let rows: Row[] = [];
  let dbUnavailable = false;

  try {
    if (isDbDisabledMode()) {
      dbUnavailable = true;
      const store = await readLocalStore();
      const branches = store.branches || [];
      const customers = store.customers || [];
      const users = store.users || [];
      rows = (store.transactions || [])
        .filter((t) => t.tenantId === tenantId && (t.type === "INCOME" || t.type === "EXPENSE"))
        .filter((t) => !periodStart || new Date(t.createdAt) >= periodStart)
        .filter((t) => !periodEnd || new Date(t.createdAt) <= periodEnd)
        .map((t) => ({
          id: t.id,
          transactionNo: t.transactionNo,
          type: t.type as "INCOME" | "EXPENSE",
          paymentMethod: t.paymentMethod,
          totalAmount: Number(t.totalAmount),
          note: t.note ?? null,
          createdAt: new Date(t.createdAt),
          branchId: t.branchId ?? null,
          branchName: branches.find((b) => b.id === t.branchId)?.name ?? null,
          customerName: customers.find((c) => c.id === t.customerId)?.fullName ?? null,
          staffUserId: t.soldByUserId ?? null,
          staffName: users.find((u) => u.id === t.soldByUserId)?.fullName ?? null,
        }));
    } else {
      const txs = await prisma.transaction.findMany({
        where: {
          tenantId,
          type: { in: ["INCOME", "EXPENSE"] },
          ...(dateWhere ? { createdAt: dateWhere } : {}),
        },
        orderBy: { createdAt: "desc" },
        include: { branch: true, customer: true, soldByUser: { select: { fullName: true } } },
      });
      rows = txs.map((t) => ({
        id: t.id,
        transactionNo: t.transactionNo,
        type: t.type as "INCOME" | "EXPENSE",
        paymentMethod: t.paymentMethod,
        totalAmount: Number(t.totalAmount),
        note: t.note,
        createdAt: t.createdAt,
        branchId: t.branchId,
        branchName: t.branch?.name ?? null,
        customerName: t.customer?.fullName ?? null,
        staffUserId: t.soldByUserId,
        staffName: t.soldByUser?.fullName ?? null,
      }));
    }
  } catch {
    dbUnavailable = true;
  }

  rows = rows.filter((r) => countsInReports(r.note));

  let soldItemRows: SoldItemRow[] = [];
  let purchaseRows: PurchaseRow[] = [];

  try {
    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      purchaseRows = (store.stockItems || [])
        .filter((s) => s.tenantId === tenantId && !s.isCatalog && s.quantity > 0)
        .filter((s) => !periodStart || new Date(s.purchaseDate || s.createdAt || Date.now()) >= periodStart)
        .filter((s) => !periodEnd || new Date(s.purchaseDate || s.createdAt || Date.now()) <= periodEnd)
        .map((s) => ({
          id: s.id,
          purchaseDate: new Date(s.purchaseDate || s.createdAt || Date.now()),
          name: s.name,
          sku: s.sku,
          quantity: s.quantity,
          purchasePrice: Number(s.purchasePrice),
          totalCost: Number(s.purchasePrice) * s.quantity,
        }));
    } else {
      const soldItems = await prisma.transactionItem.findMany({
        where: {
          transaction: {
            type: "INCOME",
            tenantId,
            ...(dateWhere ? { createdAt: dateWhere } : {}),
          },
        },
        include: {
          product: true,
          transaction: { select: { createdAt: true, paymentMethod: true, soldByUser: { select: { fullName: true } } } },
        },
        orderBy: { transaction: { createdAt: "desc" } },
      });
      soldItemRows = soldItems.map((ti) => {
        const unitCost = Number(ti.unitCost) > 0 ? Number(ti.unitCost) : Number(ti.product?.purchasePrice ?? 0);
        return {
          id: ti.id,
          createdAt: ti.transaction.createdAt,
          productName: ti.product?.name ?? "Bilinmeyen Ürün",
          quantity: ti.quantity,
          unitPrice: Number(ti.unitPrice),
          lineTotal: Number(ti.lineTotal),
          estCost: ti.quantity * unitCost,
          paymentMethod: ti.transaction.paymentMethod,
          staffName: ti.transaction.soldByUser?.fullName ?? null,
        };
      });

      const stockItems = await prisma.stockItem.findMany({
        where: {
          tenantId,
          isCatalog: false,
          ...(dateWhere ? { purchaseDate: dateWhere } : {}),
        },
        orderBy: { purchaseDate: "desc" },
      });
      purchaseRows = stockItems.map((s) => ({
        id: s.id,
        purchaseDate: s.purchaseDate,
        name: s.name,
        sku: s.sku,
        quantity: s.quantity,
        purchasePrice: Number(s.purchasePrice),
        totalCost: Number(s.purchasePrice) * s.quantity,
      }));
    }
  } catch {
    // best-effort: leave arrays empty rather than failing the whole page
  }

  const totalSoldRevenue = soldItemRows.reduce((sum, r) => sum + r.lineTotal, 0);
  const totalEstCost = soldItemRows.reduce((sum, r) => sum + r.estCost, 0);
  const grossProfit = totalSoldRevenue - totalEstCost;
  const totalPurchaseCost = purchaseRows.reduce((sum, r) => sum + r.totalCost, 0);

  const incomeRows = rows.filter((r) => r.type === "INCOME");
  const expenseRows = rows.filter((r) => r.type === "EXPENSE");
  const totalIncome = incomeRows.reduce((sum, r) => sum + r.totalAmount, 0);
  const totalExpense = expenseRows.reduce((sum, r) => sum + r.totalAmount, 0);
  const cardIncome = incomeRows
    .filter((r) => r.paymentMethod === "CREDIT_CARD" || r.paymentMethod === "INSTALLMENT")
    .reduce((sum, r) => sum + r.totalAmount, 0);

  const branchMap = new Map<string, { name: string; total: number; count: number }>();
  for (const r of incomeRows) {
    const key = r.branchId ?? "__unassigned__";
    const name = r.branchName ?? "Şubesi seçilmemiş";
    const entry = branchMap.get(key) ?? { name, total: 0, count: 0 };
    entry.total += r.totalAmount;
    entry.count += 1;
    branchMap.set(key, entry);
  }
  const branchBreakdown = Array.from(branchMap.values()).sort((a, b) => b.total - a.total);
  const unassignedIncome = branchMap.get("__unassigned__")?.total ?? 0;

  const staffMap = new Map<string, { name: string; total: number; count: number }>();
  for (const r of incomeRows) {
    const key = r.staffUserId ?? "__unassigned__";
    const name = r.staffName ?? "Personeli belli değil";
    const entry = staffMap.get(key) ?? { name, total: 0, count: 0 };
    entry.total += r.totalAmount;
    entry.count += 1;
    staffMap.set(key, entry);
  }
  const staffBreakdown = Array.from(staffMap.values()).sort((a, b) => b.total - a.total);
  const unassignedStaffIncome = staffMap.get("__unassigned__")?.total ?? 0;

  return {
    rows,
    soldItemRows,
    purchaseRows,
    dbUnavailable,
    totalIncome,
    totalExpense,
    totalSoldRevenue,
    totalEstCost,
    grossProfit,
    totalPurchaseCost,
    branchBreakdown,
    unassignedIncome,
    staffBreakdown,
    unassignedStaffIncome,
    cardIncome,
  };
}

const money = (value: number) => `${value.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL`;

function Change({ current, previous, lowerIsBetter = false }: { current: number; previous?: number; lowerIsBetter?: boolean }) {
  if (previous === undefined || (previous === 0 && current === 0)) return null;
  if (previous === 0) return <p>Önceki dönemde yok</p>;
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const good = lowerIsBetter ? pct <= 0 : pct >= 0;
  return (
    <p className={good ? "!text-emerald-700" : "!text-red-700"}>
      Önceki döneme göre %{Math.abs(pct).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} {pct >= 0 ? "arttı" : "azaldı"}
    </p>
  );
}

function ShareList({ rows, total }: { rows: { name: string; total: number; count: number }[]; total: number }) {
  if (rows.length === 0) return <p className="muted mt-3">Bu dönemde satış yok.</p>;
  return (
    <ul className="share-list">
      {rows.map((r, index) => (
        <li key={index}>
          <span>{r.name}</span>
          <span><b className="font-semibold text-slate-900">{money(r.total)}</b> <span className="text-slate-600">({r.count} işlem)</span></span>
          <i style={{ width: `${total > 0 ? Math.max(1, (r.total / total) * 100) : 0}%` }} />
        </li>
      ))}
    </ul>
  );
}

export default async function VeriAnaliziPage({
  searchParams,
}: {
  searchParams?: { period?: string; from?: string; to?: string; compare?: string };
}) {
  const rawFrom = dateOnly(searchParams?.from);
  const isCustomRange = rawFrom !== "";

  const selectedPeriod: Period =
    searchParams?.period === "day" || searchParams?.period === "week" || searchParams?.period === "month" || searchParams?.period === "all"
      ? (searchParams.period as Period)
      : "month";

  let periodStart: Date | null;
  let periodEnd: Date | null = null;

  if (isCustomRange) {
    periodStart = dayStart(rawFrom);
    periodEnd = dateOnly(searchParams?.to) ? new Date(dayStart(dateOnly(searchParams?.to)).getTime() + 86_399_999) : new Date();
  } else {
    const today = todayIso();
    periodStart =
      selectedPeriod === "day" ? dayStart(today)
      : selectedPeriod === "week" ? dayStart(addDays(today, -6))
      : selectedPeriod === "month" ? dayStart(`${today.slice(0, 7)}-01`)
      : null;
  }

  const sessionUser = getSessionUser();
  const tenantId = await getEffectiveTenantId(sessionUser);

  const data = await loadFinancials(tenantId, periodStart, periodEnd);

  const compareEnabled = isCustomRange && searchParams?.compare === "1" && !!periodStart;
  let compareData: Financials | null = null;
  let comparePeriodStart: Date | null = null;
  let comparePeriodEnd: Date | null = null;
  if (compareEnabled && periodStart) {
    const effectiveEnd = periodEnd ?? new Date();
    const durationMs = effectiveEnd.getTime() - periodStart.getTime();
    comparePeriodEnd = new Date(periodStart.getTime() - 1);
    comparePeriodStart = new Date(comparePeriodEnd.getTime() - durationMs);
    compareData = await loadFinancials(tenantId, comparePeriodStart, comparePeriodEnd);
  }

  const {
    rows,
    soldItemRows,
    purchaseRows,
    dbUnavailable,
    totalIncome,
    totalEstCost,
    totalPurchaseCost,
    branchBreakdown,
    unassignedIncome,
    staffBreakdown,
    unassignedStaffIncome,
    cardIncome,
  } = data;

  let cardCommissionRate = 0;
  try {
    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const customer = store.customers.find((c) => c.id === tenantId);
      const meta = customer?.notes ? JSON.parse(customer.notes) : {};
      cardCommissionRate = Number(meta?.cardCommissionRate) || 0;
    } else if (tenantId) {
      const customer = await prisma.customer.findUnique({ where: { id: tenantId }, select: { notes: true } });
      const meta = customer?.notes ? JSON.parse(customer.notes) : {};
      cardCommissionRate = Number(meta?.cardCommissionRate) || 0;
    }
  } catch {
    cardCommissionRate = 0;
  }
  const summarize = (d: Financials) =>
    profitSummary(d.rows, { cost: d.totalEstCost, cardCommission: d.cardIncome * (cardCommissionRate / 100) });
  const summary = summarize(data);
  const before = compareData ? summarize(compareData) : null;
  const commission = cardIncome * (cardCommissionRate / 100);

  const incomeRows = rows.filter((r) => r.type === "INCOME");
  const expenseRows = rows.filter((r) => r.type === "EXPENSE");

  const soldItemsCsv = rowsToCsv(soldItemRows, [
    { header: "Tarih", accessor: (r) => r.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) },
    { header: "Ürün", accessor: (r) => r.productName },
    { header: "Adet", accessor: (r) => r.quantity },
    { header: "Tutar (TL)", accessor: (r) => r.lineTotal },
    { header: "Tahmini Kâr (TL)", accessor: (r) => r.lineTotal - r.estCost },
    { header: "Ödeme", accessor: (r) => PAYMENT_LABELS[r.paymentMethod] ?? r.paymentMethod },
    { header: "Personel", accessor: (r) => r.staffName ?? "" },
  ]);
  const incomeCsv = rowsToCsv(incomeRows, [
    { header: "Tarih", accessor: (r) => r.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) },
    { header: "Şube", accessor: (r) => r.branchName ?? "Şubesiz" },
    { header: "Ödeme", accessor: (r) => PAYMENT_LABELS[r.paymentMethod] ?? r.paymentMethod },
    { header: "Tutar (TL)", accessor: (r) => r.totalAmount },
  ]);
  const expenseCsv = rowsToCsv(expenseRows, [
    { header: "Tarih", accessor: (r) => r.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) },
    { header: "Şube", accessor: (r) => r.branchName ?? "Şubesiz" },
    { header: "Açıklama", accessor: (r) => r.note ?? "" },
    { header: "Tutar (TL)", accessor: (r) => r.totalAmount },
  ]);

  const periodLabel = isCustomRange
    ? `${periodStart!.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} - ${(periodEnd ?? new Date()).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}`
    : selectedPeriod === "day"
    ? "bugün"
    : selectedPeriod === "week"
    ? "son 7 gün"
    : selectedPeriod === "month"
    ? "bu ay"
    : "bütün kayıtlar";

  const steps = [
    ["Satış geliri", summary.income],
    ["Satılan ürünlerin maliyeti", -totalEstCost],
    ["İşletme giderleri", -summary.operatingExpense],
    ["Kart komisyonu", -commission],
  ] as const;

  return (
    <section className="space-y-5">
      <div className="page-head">
        <div>
          <h1>Kâr Zarar ve Analiz</h1>
          <p>Satışlar, ürün maliyeti ve giderlerden kalan kâr.</p>
        </div>
        <VeriAnaliziFilters
          selectedPeriod={selectedPeriod}
          isCustomRange={isCustomRange}
          fromValue={rawFrom}
          toValue={dateOnly(searchParams?.to)}
          compareEnabled={compareEnabled}
        />
      </div>

      {dbUnavailable && <p className="notice">Veritabanına şu anda ulaşılamıyor, rakamlar eksik olabilir.</p>}
      {compareData && comparePeriodStart && comparePeriodEnd && (
        <p className="text-sm text-slate-600">
          {comparePeriodStart.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} ile{" "}
          {comparePeriodEnd.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} arasıyla karşılaştırılıyor.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="panel p-5">
          <dl className="figure">
            <dt>Tahmini net kâr ({periodLabel})</dt>
            <dd className={`!text-[2.1rem] ${summary.profit < 0 ? "!text-red-700" : ""}`}>{money(summary.profit)}</dd>
            <Change current={summary.profit} previous={before?.profit} />
          </dl>
          <dl className="mt-4 divide-y divide-slate-200 border-t border-slate-200 text-sm">
            {steps.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-slate-700">{label}</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{money(value === 0 ? 0 : value)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-slate-600">
            {cardCommissionRate > 0
              ? `Komisyon, ${money(cardIncome)} kartlı satış üzerinden %${cardCommissionRate.toLocaleString("tr-TR")} ile hesaplandı.`
              : "Kart komisyonu oranı girilmediği için düşülmedi. Oranı Ayarlar sayfasından girebilirsiniz."}{" "}
            Toptan satılan ürünlerin maliyeti kayıtlı olmadığından hesaba girmez.
          </p>
        </div>
        <dl className="panel grid content-start gap-5 p-5 sm:grid-cols-2 lg:grid-cols-1">
          <div className="figure small"><dt>Satış geliri</dt><dd>{money(summary.income)}</dd><Change current={summary.income} previous={before?.income} /></div>
          <div className="figure small"><dt>Toplam gider</dt><dd>{money(summary.expense)}</dd><Change current={summary.expense} previous={before?.expense} lowerIsBetter />{summary.goodsPurchase > 0 && <p>{money(summary.goodsPurchase)} kadarı mal alımı</p>}</div>
          <div className="figure small"><dt>Stoğa giren ürünlerin maliyeti</dt><dd>{money(totalPurchaseCost)}</dd><Change current={totalPurchaseCost} previous={compareData?.totalPurchaseCost} /></div>
        </dl>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel min-w-0 p-5">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h2 className="panel-title">Satılan ürünler</h2>
            <DownloadCsvButton
              csv={soldItemsCsv}
              rowCount={soldItemRows.length}
              filename={`ne-sattim-${periodLabel.replace(/\s/g, "-")}`}
            />
          </div>
          <p className="muted mb-3">Kâr, satış anındaki alış maliyetine göre hesaplanır.</p>
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            {soldItemRows.length === 0 ? (
              <p className="muted">{dbUnavailable ? "Bu görünüm gerçek veritabanı gerektirir." : "Bu dönemde satış kaydı yok."}</p>
            ) : (
              <table className="data-table w-full">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Ürün</th>
                    <th className="!text-right">Adet</th>
                    <th className="!text-right">Tutar</th>
                    <th className="!text-right">Kâr</th>
                    <th>Ödeme</th>
                    <th>Personel</th>
                  </tr>
                </thead>
                <tbody>
                  {soldItemRows.slice(0, 150).map((r) => {
                    const margin = r.lineTotal - r.estCost;
                    return (
                      <tr key={r.id}>
                        <td>{r.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}</td>
                        <td className="font-semibold">{r.productName}</td>
                        <td className="text-right tabular-nums">{r.quantity}</td>
                        <td className="text-right font-semibold tabular-nums">{r.lineTotal.toLocaleString("tr-TR")} TL</td>
                        <td className={`text-right font-semibold tabular-nums ${margin < 0 ? "text-red-700" : ""}`}>{margin.toLocaleString("tr-TR")} TL</td>
                        <td>{PAYMENT_LABELS[r.paymentMethod] ?? r.paymentMethod}</td>
                        <td>{r.staffName ?? "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="panel min-w-0 p-5">
          <h2 className="panel-title">Stoğa giren ürünler</h2>
          <p className="muted mb-3">Adet, bugün elde kalan miktardır.</p>
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            {purchaseRows.length === 0 ? (
              <p className="muted">Bu dönemde stok girişi yok.</p>
            ) : (
              <table className="data-table w-full">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Ürün</th>
                    <th className="!text-right">Adet</th>
                    <th className="!text-right">Maliyet</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseRows.slice(0, 150).map((r) => (
                    <tr key={r.id}>
                      <td>{r.purchaseDate.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}</td>
                      <td className="font-semibold">{r.name}</td>
                      <td className="text-right tabular-nums">{r.quantity}</td>
                      <td className="text-right font-semibold tabular-nums">{r.totalCost.toLocaleString("tr-TR")} TL</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="panel-title">Şubelere göre satış</h2>
          {unassignedIncome > 0 && <p className="muted mt-1">{money(unassignedIncome)} satışta şube seçilmemiş.</p>}
          <ShareList rows={branchBreakdown} total={summary.income} />
        </div>
        <div className="panel p-5">
          <h2 className="panel-title">Personele göre satış</h2>
          {unassignedStaffIncome > 0 && <p className="muted mt-1">{money(unassignedStaffIncome)} satışı kimin yaptığı belli değil.</p>}
          <ShareList rows={staffBreakdown} total={summary.income} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel min-w-0 p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <h2 className="panel-title">Gelirler</h2>
            <DownloadCsvButton
              csv={incomeCsv}
              rowCount={incomeRows.length}
              filename={`gelir-tablosu-${periodLabel.replace(/\s/g, "-")}`}
            />
          </div>
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            {incomeRows.length === 0 ? (
              <p className="muted">Bu dönemde gelir kaydı yok.</p>
            ) : (
              <table className="data-table w-full">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Şube</th>
                    <th>Ödeme</th>
                    <th className="!text-right">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {incomeRows.slice(0, 100).map((r) => (
                    <tr key={r.id}>
                      <td>{r.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}</td>
                      <td>{r.branchName ?? "Şubesiz"}</td>
                      <td>{PAYMENT_LABELS[r.paymentMethod] ?? r.paymentMethod}</td>
                      <td className="text-right font-semibold tabular-nums">{r.totalAmount.toLocaleString("tr-TR")} TL</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="panel min-w-0 p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <h2 className="panel-title">Giderler</h2>
            <DownloadCsvButton
              csv={expenseCsv}
              rowCount={expenseRows.length}
              filename={`gider-tablosu-${periodLabel.replace(/\s/g, "-")}`}
            />
          </div>
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            {expenseRows.length === 0 ? (
              <p className="muted">Bu dönemde gider kaydı yok.</p>
            ) : (
              <table className="data-table w-full">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Şube</th>
                    <th>Açıklama</th>
                    <th className="!text-right">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {expenseRows.slice(0, 100).map((r) => (
                    <tr key={r.id}>
                      <td>{r.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}</td>
                      <td>{r.branchName ?? "Şubesiz"}</td>
                      <td>{r.note ?? "-"}</td>
                      <td className="text-right font-semibold tabular-nums">{r.totalAmount.toLocaleString("tr-TR")} TL</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
