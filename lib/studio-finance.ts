import { dateOnly, daysBetween, todayIso } from "@/lib/studio-date";
import { ANNUAL_DISCOUNT_PCT, PLAN_NAME, PLAN_PRICE_TRY } from "@/lib/subscription-plans";

/** Studio'dan elle tanımlanan firmaların planları. Canlı abonelik planı ayrıdır. */
export const MANUAL_PLANS = ["Lite", "Service", "Pro", "Enterprise"] as const;
export type PlanName = (typeof MANUAL_PLANS)[number];
export const isManualPlan = (plan: string): plan is PlanName => (MANUAL_PLANS as readonly string[]).includes(plan);

export type BillingLedgerEntry = {
  id: string;
  type: "CHARGE" | "COLLECTION";
  category: "LICENSE" | "SUPPORT" | "CUSTOM_DEV" | "SMS_PACK";
  amount: number;
  description: string;
  date: string;
  dueDate?: string;
  status?: "PAID" | "UNPAID";
  referenceNo?: string;
  sourceModule?: "PRICING" | "BILLING" | "HELPDESK" | "AUTOMATION" | "MANUAL";
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type PricingModel = {
  Lite: number;
  Service: number;
  Pro: number;
  Enterprise: number;
  freeBranchLimit: number;
  branchSurchargePrice: number;
  addons?: {
    annualDiscountPct?: number;
    apiPackPrice?: number;
    dbGbPrice?: number;
    customDevHourly?: number;
  };
};

export function computeLicenseAmount(params: {
  plan: string;
  branchLimit: number;
  durationMonths: number;
  pricing: PricingModel;
  applyAnnualDiscount?: boolean;
}) {
  const { plan, branchLimit, durationMonths, pricing, applyAnnualDiscount } = params;
  // Canlı abonelik planı tek fiyattır ve şube ek ücreti yoktur. Plan seçilmemişse
  // fiyat tahmin edilmez.
  const isLivePlan = plan === PLAN_NAME;
  const baseMonthly = isLivePlan ? PLAN_PRICE_TRY.monthly : isManualPlan(plan) ? Number(pricing[plan] || 0) : 0;
  const extraBranchCount = isLivePlan ? 0 : Math.max(0, branchLimit - Number(pricing.freeBranchLimit || 0));
  const extraBranchMonthly = baseMonthly ? extraBranchCount * Number(pricing.branchSurchargePrice || 0) : 0;
  const gross = (baseMonthly + extraBranchMonthly) * durationMonths;
  const discountPct = applyAnnualDiscount ? (isLivePlan ? ANNUAL_DISCOUNT_PCT : Number(pricing.addons?.annualDiscountPct || 0)) : 0;
  const discountAmount = gross * (discountPct / 100);
  const net = Math.round(gross - discountAmount);
  return {
    baseMonthly,
    extraBranchCount,
    extraBranchMonthly,
    gross,
    discountPct,
    discountAmount,
    net,
  };
}

export function normalizeLedgerEntry(input: Partial<BillingLedgerEntry>, fallbackDate = new Date().toISOString().split("T")[0]): BillingLedgerEntry {
  const nowIso = new Date().toISOString();
  const type = (input.type === "COLLECTION" ? "COLLECTION" : "CHARGE") as "CHARGE" | "COLLECTION";
  return {
    id: input.id || `ledger-${Date.now()}`,
    type,
    category: (input.category || "LICENSE") as BillingLedgerEntry["category"],
    amount: Number(input.amount || 0),
    description: String(input.description || "").trim(),
    date: input.date || fallbackDate,
    dueDate: type === "CHARGE" ? (input.dueDate || input.date || fallbackDate) : undefined,
    status: (input.status || (type === "CHARGE" ? "UNPAID" : "PAID")) as "PAID" | "UNPAID",
    referenceNo: input.referenceNo || `REF-${String(Date.now()).slice(-8)}`,
    sourceModule: (input.sourceModule || "MANUAL") as BillingLedgerEntry["sourceModule"],
    createdBy: input.createdBy || "SYSTEM",
    createdAt: input.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

export type OpenCharge = BillingLedgerEntry & { remaining: number; due: string; overdue: boolean; daysToDue: number };

/**
 * Hâlâ ödenmemiş borçlar, vadesi en eski olan önce.
 *
 * Tahsilat borca elle bağlanmadan girilebildiği için, ödendi işaretli
 * borçlardan artan tahsilat en eski açık borçtan düşülür. Böylece bakiyesi
 * sıfır olan firma "vadesi geçmiş" görünmez.
 */
export function openCharges(entries: BillingLedgerEntry[], today = todayIso()): OpenCharge[] {
  const charges = entries.filter((e) => e.type === "CHARGE");
  const sum = (rows: BillingLedgerEntry[]) => rows.reduce((total, e) => total + Number(e.amount || 0), 0);
  let credit = Math.max(
    0,
    sum(entries.filter((e) => e.type === "COLLECTION")) - sum(charges.filter((e) => e.status === "PAID")),
  );

  return charges
    .filter((e) => e.status !== "PAID")
    .map((e) => ({ ...e, due: dateOnly(e.dueDate) || dateOnly(e.date) || today }))
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((e) => {
      const used = Math.min(credit, Number(e.amount || 0));
      credit -= used;
      return { ...e, remaining: Number(e.amount || 0) - used, overdue: e.due < today, daysToDue: daysBetween(today, e.due) };
    })
    .filter((e) => e.remaining > 0);
}

export function summarizeLedger(entries: BillingLedgerEntry[], now = new Date()) {
  const totalCharges = entries.filter((e) => e.type === "CHARGE").reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalCollections = entries.filter((e) => e.type === "COLLECTION").reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const open = openCharges(entries, todayIso(now));
  const overdue = open.filter((e) => e.overdue);
  const dueIn7 = open.filter((e) => e.daysToDue >= 0 && e.daysToDue <= 7);
  const dueIn30 = open.filter((e) => e.daysToDue > 7 && e.daysToDue <= 30);
  const remaining = (rows: OpenCharge[]) => rows.reduce((sum, e) => sum + e.remaining, 0);

  return {
    totalCharges,
    totalCollections,
    netBalance: totalCharges - totalCollections,
    openAmount: remaining(open),
    overdueAmount: remaining(overdue),
    overdueCount: overdue.length,
    dueIn7Amount: remaining(dueIn7),
    dueIn7Count: dueIn7.length,
    dueIn30Amount: remaining(dueIn30),
    dueIn30Count: dueIn30.length,
  };
}

export function makeRenewalSuggestion(params: {
  tenantName: string;
  plan: string;
  branchLimit: number;
  licenseEnd: string;
  pricing: PricingModel;
  today?: Date;
}) {
  const remainingDays = daysBetween(todayIso(params.today), dateOnly(params.licenseEnd));
  const calc = computeLicenseAmount({
    plan: params.plan,
    branchLimit: params.branchLimit,
    durationMonths: 12,
    pricing: params.pricing,
    applyAnnualDiscount: true,
  });
  return {
    shouldSuggest: remainingDays <= 30,
    remainingDays,
    suggestedAmount: calc.net,
    description: `${params.plan} planı için 12 aylık yenileme önerisi (${params.tenantName})`,
  };
}
