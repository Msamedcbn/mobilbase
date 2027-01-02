import { describe, expect, it } from "vitest";
import { countsInReports, profitSummary } from "@/lib/shop-profit";

const row = (type: "INCOME" | "EXPENSE", totalAmount: number, note: string | null = null) => ({ type, totalAmount, note });

describe("profitSummary", () => {
  it("satılan ürünün maliyetini ve komisyonu kârdan düşer", () => {
    const s = profitSummary([row("INCOME", 1000), row("EXPENSE", 200, "[Kategori: Kira] Ocak")], { cost: 600, cardCommission: 25 });
    expect(s).toMatchObject({ income: 1000, expense: 200, cashDifference: 800, profit: 175 });
  });

  it("mal alımını gider sayar ama kârdan ikinci kez düşmez", () => {
    const s = profitSummary([row("INCOME", 1000), row("EXPENSE", 5000, "[WHOLESALE][EXTERNAL_PURCHASE] Belge:1")], { cost: 600, cardCommission: 0 });
    expect(s).toMatchObject({ expense: 5000, goodsPurchase: 5000, operatingExpense: 0, cashDifference: -4000, profit: 400 });
  });

  it("şubeler arası transferi ne gelir ne gider sayar", () => {
    const s = profitSummary(
      [row("INCOME", 900, "[WHOLESALE][INTERNAL_SELL] Ref:1"), row("EXPENSE", 900, "[WHOLESALE][INTERNAL_BUY] Ref:1"), row("INCOME", 100)],
      { cost: 0, cardCommission: 0 },
    );
    expect(s).toMatchObject({ income: 100, expense: 0, profit: 100 });
    expect(countsInReports("[WHOLESALE][INTERNAL_SELL] Ref:1")).toBe(false);
    expect(countsInReports(null)).toBe(true);
  });

  it("taksit tahsilatını ikinci kez gelir saymaz, satışın tamamı zaten yazılmıştır", () => {
    const s = profitSummary(
      [row("INCOME", 12000, "Manuel Taksitli Satış: 3 Taksit / Oran: %0"), row("INCOME", 4000, "Taksit Tahsilatı - TKS-1 (Taksit #1)")],
      { cost: 9000, cardCommission: 0 },
    );
    expect(s).toMatchObject({ income: 12000, profit: 3000 });
  });
});
