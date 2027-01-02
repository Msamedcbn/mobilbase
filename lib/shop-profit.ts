type Movement = { type: string; totalAmount: unknown; note?: string | null };

/**
 * Şubeler arası transfer malı dükkândan çıkarmaz; taksit tahsilatının tutarı ise
 * satış günü zaten gelir yazılmıştır. İkisi de raporda ikinci kez sayılmaz.
 */
export function countsInReports(note: string | null | undefined): boolean {
  const text = note ?? "";
  return !text.startsWith("[WHOLESALE][INTERNAL_") && !text.startsWith("Taksit Tahsilatı - ");
}

const isGoodsPurchase = (note: string | null | undefined) => (note ?? "").startsWith("[WHOLESALE][EXTERNAL_PURCHASE]");

/** Mal alımı, ürün satılana kadar stoktur; kâra satılan ürünün maliyeti üzerinden yansır. */
export function profitSummary(movements: Movement[], { cost, cardCommission }: { cost: number; cardCommission: number }) {
  let income = 0;
  let expense = 0;
  let goodsPurchase = 0;
  for (const m of movements) {
    if (!countsInReports(m.note)) continue;
    const amount = Number(m.totalAmount);
    if (m.type === "INCOME") income += amount;
    else if (m.type === "EXPENSE") {
      expense += amount;
      if (isGoodsPurchase(m.note)) goodsPurchase += amount;
    }
  }
  const operatingExpense = expense - goodsPurchase;
  return {
    income,
    expense,
    goodsPurchase,
    operatingExpense,
    cashDifference: income - expense,
    profit: income - cost - operatingExpense - cardCommission,
  };
}
