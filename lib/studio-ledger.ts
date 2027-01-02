import { normalizeLedgerEntry, openCharges, type BillingLedgerEntry } from "@/lib/studio-finance";

/** Borcu kapatır ve kalan tutar kadar tahsilat yazar. Zaten kapanmışsa kayda dokunmaz. */
export function collectCharge(ledger: BillingLedgerEntry[], chargeId: string, today: string, actor: string): BillingLedgerEntry[] {
  const charge = openCharges(ledger, today).find((e) => e.id === chargeId);
  if (!charge) return ledger;
  return [
    ...ledger.map((e) => (e.id === chargeId ? { ...e, status: "PAID" as const } : e)),
    normalizeLedgerEntry({
      id: newLedgerId(),
      type: "COLLECTION",
      category: charge.category,
      amount: charge.remaining,
      description: `Tahsilat: ${charge.description}`,
      date: today,
      status: "PAID",
      sourceModule: "BILLING",
      createdBy: actor,
    }),
  ];
}

export function newLedgerId(): string {
  return `ledger-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Sunucuda listeden çıkarılan satır silinmiş sayılır; değişmeyen satırın yalnızca kimliği gider. */
export function ledgerPatch(before: BillingLedgerEntry[], after: BillingLedgerEntry[]): Array<Partial<BillingLedgerEntry>> {
  const known = new Map(before.map((e) => [e.id, e]));
  return after.map((e) => (known.get(e.id) === e ? { id: e.id } : e));
}
