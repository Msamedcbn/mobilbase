import { addMonths, dateOnly, daysBetween } from "@/lib/studio-date";
import { computeLicenseAmount, normalizeLedgerEntry, type BillingLedgerEntry, type PricingModel } from "@/lib/studio-finance";
import { normalizeCrmTask, type CrmTask, type LeadStatus } from "@/lib/studio-crm";
import { PLAN_PRICE_TRY } from "@/lib/subscription-plans";

/**
 * Firma kaydının (Customer.notes içindeki JSON) Studio kuralları.
 * Hem sunucu hem ekranlar buradan okur; durum, gelir ve lisans hesabı başka
 * yerde tekrarlanmaz.
 */

export const MODULES = [
  { key: "pos", label: "Satış (POS)" },
  { key: "repairs", label: "Teknik servis" },
  { key: "stock", label: "Stok" },
  { key: "invoicing", label: "Fatura" },
  { key: "buyback", label: "İkinci el alım" },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];

/** Kaydı olmayan modül açık sayılır; mağaza paneli ve middleware de böyle okur. */
export const isModuleOn = (modules: Record<string, boolean> | undefined, key: string) => modules?.[key] !== false;

export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";
export type TicketMessage = { sender: "Tenant" | "Admin"; body: string; date: string };
export type Ticket = {
  id: string;
  title: string;
  category: string;
  status: TicketStatus;
  assignee: string;
  createdAt: string;
  messages: TicketMessage[];
};

export type TenantMeta = {
  plan: string;
  licenseStart: string;
  licenseEnd: string;
  branchLimit: number;
  modules: Record<string, boolean>;
  rolePermissions: Record<string, string[]>;
  leadStatus: string;
  leadHistory: Array<{ date: string; note: string; author?: string }>;
  nextActionDate: string;
  ownerUserId: string;
  expectedDealAmount: number;
  lostReason: string;
  wonSource: string;
  crmTasks: CrmTask[];
  tickets: Ticket[];
  billingLedger: BillingLedgerEntry[];
  isFrozen: boolean;
  isTrial: boolean;
  trialExpiresAt: string;
  taxOffice: string;
  taxNumber: string;
  authorizedPerson: string;
  city: string;
  polarSubscriptionId: string;
  polarSubscriptionStatus: string;
  polarProductId: string;
  polarProductName: string;
  polarCancelAtPeriodEnd: boolean;
};

type Json = Record<string, any>;

function parseNotes(notes: string | null | undefined): Json {
  if (!notes) return {};
  try {
    const parsed = JSON.parse(notes);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
/** Eski kayıtların bir kısmı kimliksiz; sıra numarası okurken de yazarken de aynı kimliği verir. */
const withIds = (value: unknown, prefix: string): any[] =>
  list(value).map((item, index) => (item?.id ? item : { ...item, id: `${prefix}-${index + 1}` }));
const text = (value: unknown): string => (typeof value === "string" ? value : value == null ? "" : String(value));

export function isTenantNotes(notes: string | null | undefined): boolean {
  return Boolean(parseNotes(notes).isSaaS);
}

/** Kaydı okur. Kayıtta olmayan bilgi boş döner, hiçbir zaman örnek veriyle doldurulmaz. */
export function readTenantMeta(notes: string | null | undefined): TenantMeta {
  const raw = parseNotes(notes);
  return {
    plan: text(raw.plan),
    licenseStart: dateOnly(raw.licenseStart),
    licenseEnd: dateOnly(raw.licenseEnd),
    branchLimit: Number(raw.branchLimit) || 0,
    modules: raw.modules && typeof raw.modules === "object" ? raw.modules : {},
    rolePermissions: raw.rolePermissions && typeof raw.rolePermissions === "object" ? raw.rolePermissions : {},
    leadStatus: text(raw.leadStatus),
    leadHistory: list(raw.leadHistory),
    nextActionDate: dateOnly(raw.nextActionDate),
    ownerUserId: text(raw.ownerUserId),
    expectedDealAmount: Number(raw.expectedDealAmount) || 0,
    lostReason: text(raw.lostReason),
    wonSource: text(raw.wonSource),
    crmTasks: withIds(raw.crmTasks, "gorev").map(normalizeCrmTask),
    tickets: withIds(raw.tickets, "talep").map((t) => ({
      id: text(t?.id),
      title: text(t?.title) || "Başlıksız talep",
      category: text(t?.category) || "OTHER",
      status: ["OPEN", "IN_PROGRESS", "RESOLVED"].includes(t?.status) ? t.status : "OPEN",
      // Mağaza tarafı atanmamış talebi "Boşta" diye yazıyor.
      assignee: !t?.assignee || t.assignee === "Boşta" ? "" : text(t.assignee),
      createdAt: text(t?.createdAt),
      messages: list(t?.messages),
    })),
    billingLedger: withIds(raw.billingLedger, "kayit").map((entry) => normalizeLedgerEntry(entry)),
    isFrozen: raw.isFrozen === true,
    isTrial: raw.isTrial === true,
    trialExpiresAt: dateOnly(raw.trialExpiresAt),
    taxOffice: text(raw.taxOffice),
    taxNumber: text(raw.taxNumber),
    authorizedPerson: text(raw.authorizedPerson),
    city: text(raw.city),
    polarSubscriptionId: text(raw.polarSubscriptionId),
    polarSubscriptionStatus: text(raw.polarSubscriptionStatus),
    polarProductId: text(raw.polarProductId),
    polarProductName: text(raw.polarProductName),
    polarCancelAtPeriodEnd: raw.polarCancelAtPeriodEnd === true,
  };
}

// ─── Güvenli kayıt ────────────────────────────────────────────────────────────

/** Bu alanların kendi işlemleri var (dondurma, deneme, ödeme sağlayıcısı). */
function isProtectedField(key: string) {
  return key === "isFrozen" || key === "frozenUserIds" || key === "isTrial" || key === "trialExpiresAt" || key.startsWith("polar");
}

const isPlainObject = (value: unknown): value is Json => Boolean(value) && typeof value === "object" && !Array.isArray(value);

function withoutUndefined(value: Json): Json {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));
}

function mergeById(stored: any[], sent: any[], keepUnsent: (item: any) => boolean): any[] {
  const storedById = new Map(stored.map((item) => [item?.id, item]));
  const sentById = new Map(sent.map((item) => [item?.id, item]));
  const merge = (item: any) => ({ ...(storedById.get(item?.id) ?? {}), ...withoutUndefined(item) });

  // Ekran açıldıktan sonra gelen kayıtlar yerlerini korur.
  const kept = stored.filter((item) => !sentById.has(item?.id) && keepUnsent(item));
  const merged = sent.map(merge);
  if (!kept.length) return merged;
  const storedOrder = stored.filter((item) => sentById.has(item?.id) || keepUnsent(item));
  const fresh = merged.filter((item) => !storedById.has(item?.id));
  return [...storedOrder.map((item) => (sentById.has(item?.id) ? merge(sentById.get(item.id)) : item)), ...fresh];
}

function mergeMessages(stored: TicketMessage[], sent: TicketMessage[]): TicketMessage[] {
  const key = (m: TicketMessage) => JSON.stringify([m?.sender, m?.body, m?.date]);
  const remaining = stored.map(key);
  const added = sent.filter((message) => {
    const at = remaining.indexOf(key(message));
    if (at === -1) return true;
    remaining.splice(at, 1);
    return false;
  });
  return [...stored, ...added];
}

/**
 * Ekrandan gelen kaydı saklanan kaydın üstüne işler.
 *
 * Gönderilmeyen alan silinmez. Cari kayıtta listeden çıkarılan satır silinmiş
 * sayılır; ödeme sağlayıcısının yazdığı tahsilat ve mağazanın bu arada açtığı
 * destek talebi ise her durumda korunur.
 */
export function mergeTenantMetadata(current: Json, incoming: Json): Json {
  const next: Json = { ...current };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined || isProtectedField(key)) continue;

    if (key === "billingLedger" && Array.isArray(value)) {
      next[key] = mergeById(withIds(current[key], "kayit"), value, (e) => text(e?.id).startsWith("polar-pay-"));
    } else if (key === "tickets" && Array.isArray(value)) {
      const stored = withIds(current[key], "talep");
      const storedById = new Map(stored.map((t) => [t.id, t]));
      const sent = value.map((t) =>
        Array.isArray(t?.messages) ? { ...t, messages: mergeMessages(list(storedById.get(t.id)?.messages), t.messages) } : t,
      );
      next[key] = mergeById(stored, sent, () => true);
    } else if (key === "crmTasks" && Array.isArray(value)) {
      next[key] = mergeById(withIds(current[key], "gorev"), value, () => false);
    } else if ((key === "modules" || key === "rolePermissions") && isPlainObject(value)) {
      next[key] = { ...(isPlainObject(current[key]) ? current[key] : {}), ...withoutUndefined(value) };
    } else {
      next[key] = value;
    }
  }
  return next;
}

// ─── İşlem geçmişi ────────────────────────────────────────────────────────────

export type TenantChange = { action: string; targetType: "LICENSE" | "LEDGER" | "LEAD" | "HELPDESK"; detail: string };

const money = (amount: unknown) => `${(Number(amount) || 0).toLocaleString("tr-TR")} TL`;
const entryLabel = (e: any) => `${text(e?.description) || "açıklamasız"}, ${money(e?.amount)}`;
const entryKind = (e: any) => (e?.type === "COLLECTION" ? "Tahsilat" : "Borç");

export function describeTenantChanges(before: Json, after: Json): TenantChange[] {
  const changes: TenantChange[] = [];

  const licence: string[] = [];
  if (dateOnly(before.licenseEnd) !== dateOnly(after.licenseEnd)) {
    licence.push(`Lisans bitişi: ${dateOnly(before.licenseEnd) || "yok"} yerine ${dateOnly(after.licenseEnd) || "yok"}`);
  }
  if (text(before.plan) !== text(after.plan)) licence.push(`Plan: ${text(before.plan) || "yok"} yerine ${text(after.plan)}`);
  if (Number(before.branchLimit || 0) !== Number(after.branchLimit || 0)) {
    licence.push(`Şube hakkı: ${Number(before.branchLimit || 0)} yerine ${Number(after.branchLimit || 0)}`);
  }
  if (licence.length) changes.push({ action: "LICENSE_CHANGED", targetType: "LICENSE", detail: licence.join(". ") });

  const toggled = (on: boolean) =>
    MODULES.filter((m) => isModuleOn(before.modules, m.key) !== on && isModuleOn(after.modules, m.key) === on).map((m) => m.label);
  const opened = toggled(true);
  const closed = toggled(false);
  if (opened.length || closed.length) {
    const parts = [
      opened.length ? `Açılan modül: ${opened.join(", ")}` : "",
      closed.length ? `Kapatılan modül: ${closed.join(", ")}` : "",
    ];
    changes.push({ action: "MODULES_CHANGED", targetType: "LICENSE", detail: parts.filter(Boolean).join(". ") });
  }

  const oldEntries = new Map(withIds(before.billingLedger, "kayit").map((e) => [e?.id, e]));
  const newEntries = new Map(withIds(after.billingLedger, "kayit").map((e) => [e?.id, e]));
  for (const [id, entry] of newEntries) {
    const old = oldEntries.get(id);
    if (!old) {
      changes.push({ action: "LEDGER_ADDED", targetType: "LEDGER", detail: `${entryKind(entry)} eklendi: ${entryLabel(entry)}` });
    } else if (["amount", "status", "dueDate", "description"].some((k) => text(old[k]) !== text(entry[k]))) {
      const paid = old.status !== "PAID" && entry.status === "PAID";
      changes.push({
        action: "LEDGER_UPDATED",
        targetType: "LEDGER",
        detail: `${entryKind(entry)} ${paid ? "ödendi olarak işaretlendi" : "değiştirildi"}: ${entryLabel(entry)}`,
      });
    }
  }
  for (const [id, entry] of oldEntries) {
    if (!newEntries.has(id)) {
      changes.push({ action: "LEDGER_REMOVED", targetType: "LEDGER", detail: `${entryKind(entry)} silindi: ${entryLabel(entry)}` });
    }
  }

  if (text(before.leadStatus) !== text(after.leadStatus)) {
    changes.push({
      action: "LEAD_STAGE_CHANGED",
      targetType: "LEAD",
      detail: `Satış aşaması: ${stageLabel(text(before.leadStatus))} yerine ${stageLabel(text(after.leadStatus))}`,
    });
  }
  return changes;
}

// ─── Durum ve satış aşaması ───────────────────────────────────────────────────

export type FirmStatus = "FROZEN" | "EXPIRED" | "TRIAL" | "ENDING" | "ACTIVE" | "LEAD";

export const FIRM_STATUS_LABEL: Record<FirmStatus, string> = {
  FROZEN: "Dondurulmuş",
  EXPIRED: "Süresi doldu",
  TRIAL: "Deneme",
  ENDING: "Yakında bitiyor",
  ACTIVE: "Aktif",
  LEAD: "Aday",
};

export const STAGES: Array<{ key: LeadStatus; label: string }> = [
  { key: "LEAD", label: "Yeni aday" },
  { key: "NEGOTIATION", label: "Görüşülüyor" },
  { key: "OFFER_SENT", label: "Teklif verildi" },
  { key: "WON", label: "Kazanıldı" },
  { key: "LOST", label: "Kaybedildi" },
];

export function stageLabel(key: string): string {
  if (key === "TRIAL_ACTIVE") return "Deneme";
  return STAGES.find((s) => s.key === key)?.label ?? "Belirsiz";
}

/** Kayıttaki aşamayı satış panosunun beş sütunundan birine yerleştirir. */
export function leadStage(meta: TenantMeta): LeadStatus {
  if (STAGES.some((s) => s.key === meta.leadStatus)) return meta.leadStatus as LeadStatus;
  if (meta.leadStatus === "TRIAL_ACTIVE" || meta.isTrial) return "NEGOTIATION";
  return meta.licenseEnd ? "WON" : "LEAD";
}

/** Erişimin son günü. Denemede deneme süresi, değilse lisans. */
export function accessEnd(meta: TenantMeta): string {
  return meta.isTrial ? meta.trialExpiresAt || meta.licenseEnd : meta.licenseEnd;
}

export const ENDING_SOON_DAYS = 30;

export function firmStatus(meta: TenantMeta, today: string): FirmStatus {
  const end = accessEnd(meta);
  if (meta.isFrozen) return "FROZEN";
  if (end && end < today) return "EXPIRED";
  if (meta.isTrial) return "TRIAL";
  if (leadStage(meta) !== "WON") return "LEAD";
  if (end && daysBetween(today, end) <= ENDING_SOON_DAYS) return "ENDING";
  return "ACTIVE";
}

// ─── Gelir ve lisans ──────────────────────────────────────────────────────────

export function isSubscriber(meta: TenantMeta): boolean {
  return Boolean(meta.polarSubscriptionId) && meta.polarSubscriptionStatus !== "revoked";
}

export function isAnnualSubscription(meta: TenantMeta): boolean {
  const annualId = process.env.NEXT_PUBLIC_POLAR_PRODUCT_ANNUAL;
  if (annualId && meta.polarProductId) return meta.polarProductId === annualId;
  if (/yıl|annual|year/i.test(meta.polarProductName)) return true;
  const lastPayment = meta.billingLedger.filter((e) => e.id.startsWith("polar-pay-")).at(-1);
  return Boolean(lastPayment && lastPayment.amount > PLAN_PRICE_TRY.monthly * 6);
}

export function monthlyRevenue(meta: TenantMeta, pricing: PricingModel, today: string): number {
  const status = firmStatus(meta, today);
  if (status !== "ACTIVE" && status !== "ENDING") return 0;
  if (isSubscriber(meta)) return isAnnualSubscription(meta) ? PLAN_PRICE_TRY.annual / 12 : PLAN_PRICE_TRY.monthly;
  const { baseMonthly, extraBranchMonthly } = computeLicenseAmount({
    plan: meta.plan,
    branchLimit: meta.branchLimit,
    durationMonths: 1,
    pricing,
  });
  return baseMonthly + extraBranchMonthly;
}

export function licencePrice(
  meta: Pick<TenantMeta, "plan" | "branchLimit">,
  months: number,
  pricing: PricingModel,
): { amount: number; discountPct: number } {
  const calc = computeLicenseAmount({
    plan: meta.plan,
    branchLimit: meta.branchLimit,
    durationMonths: months,
    pricing,
    applyAnnualDiscount: months >= 12,
  });
  return { amount: calc.net, discountPct: calc.discountPct };
}

export function extendLicense(
  meta: Pick<TenantMeta, "plan" | "branchLimit" | "licenseEnd">,
  pricing: PricingModel,
  today: string,
): { licenseEnd: string; amount: number; discountPct: number } {
  const from = meta.licenseEnd > today ? meta.licenseEnd : today;
  return { licenseEnd: addMonths(from, 12), ...licencePrice(meta, 12, pricing) };
}
