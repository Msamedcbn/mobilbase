import { fail, ok } from "@/lib/api-response";
import { getEffectiveTenantId, requireRole } from "@/lib/auth";
import { readLocalStore } from "@/lib/local-store";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";

const MODULES = ["pos", "repairs", "stock", "buyback", "invoicing"] as const;

async function shopNotes(tenantId: string | null): Promise<string | null | undefined> {
  if (!tenantId) return undefined;
  if (isDbDisabledMode()) return (await readLocalStore()).customers.find((c) => c.id === tenantId)?.notes;
  return (await prisma.customer.findUnique({ where: { id: tenantId }, select: { notes: true } }))?.notes;
}

/** Mağazanın kendi aboneliği. Platformun görüşme notları gibi iç bilgileri buradan çıkmaz. */
export async function GET() {
  const auth = requireRole(["ADMIN", "MANAGER"]);
  if (auth.error) return auth.error;

  const notes = await shopNotes(await getEffectiveTenantId(auth.user));
  if (notes === undefined) return fail("Mağaza kaydı bulunamadı", "NOT_FOUND", 404);
  let meta: Record<string, any> = {};
  try {
    meta = JSON.parse(notes || "{}");
  } catch {
    // Bozuk kayıt lisans bilgisini boş gösterir; sayfa yine açılır.
  }

  return ok({
    plan: meta.plan ?? null,
    isTrial: Boolean(meta.isTrial),
    isFrozen: Boolean(meta.isFrozen),
    licenseStart: meta.licenseStart ?? null,
    licenseEnd: meta.licenseEnd ?? null,
    branchLimit: meta.branchLimit ?? null,
    smsQuota: Number(meta.smsQuota ?? 0),
    smsUsed: Number(meta.smsUsed ?? 0),
    subscribed: Boolean(meta.polarSubscriptionId),
    subscriptionStatus: meta.polarSubscriptionStatus ?? null,
    periodEnd: meta.polarCurrentPeriodEnd ?? null,
    cancelAtPeriodEnd: Boolean(meta.polarCancelAtPeriodEnd),
    modules: Object.fromEntries(MODULES.map((m) => [m, meta.modules?.[m] !== false])),
    billingLedger: (Array.isArray(meta.billingLedger) ? meta.billingLedger : []).map((e: any) => ({
      id: e.id,
      type: e.type,
      amount: Number(e.amount ?? 0),
      description: e.description ?? "",
      date: e.date ?? null,
      dueDate: e.dueDate ?? null,
      status: e.status ?? null,
    })),
  });
}
