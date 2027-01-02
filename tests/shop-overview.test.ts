import { describe, expect, it } from "vitest";
import { buildShopOverview, categoryShares, changeFrom, daySeries, greetingFor, monthSeries, periodRange } from "@/lib/shop-overview";

const at = (iso: string) => new Date(iso);
const income = (createdAt: string, totalAmount = 100) => ({ type: "INCOME", totalAmount, createdAt });
const expense = (createdAt: string, totalAmount = 40) => ({ type: "EXPENSE", totalAmount, createdAt });
const empty = { transactions: [], entries: [], repairs: [], categories: [], customerCount: 0, debitTotal: 0, creditTotal: 0 };

describe("periodRange", () => {
  it("starts the day at midnight in Istanbul, not at server midnight", () => {
    // 01:30 İstanbul, UTC'de hâlâ bir önceki gün
    const range = periodRange("day", at("2027-01-14T22:30:00Z"));
    expect(range.from.toISOString()).toBe("2027-01-14T21:00:00.000Z");
  });
  it("compares a part month with the same part of the previous month", () => {
    const range = periodRange("month", at("2027-02-10T09:00:00Z"));
    expect(range.from.toISOString()).toBe("2027-01-31T21:00:00.000Z");
    expect(range.previousFrom.toISOString()).toBe("2026-12-31T21:00:00.000Z");
    expect(range.previousTo.toISOString()).toBe("2027-01-10T09:00:00.000Z");
  });
  it("never lets the previous month run into the current one", () => {
    const range = periodRange("month", at("2027-03-31T09:00:00Z"));
    expect(range.previousTo.getTime()).toBeLessThanOrEqual(range.from.getTime());
  });
  it("covers today and the six days before it for a week", () => {
    const range = periodRange("week", at("2027-01-15T09:00:00Z"));
    expect(range.from.toISOString()).toBe("2027-01-08T21:00:00.000Z");
    expect(range.previousFrom.toISOString()).toBe("2027-01-01T21:00:00.000Z");
  });
});

describe("changeFrom", () => {
  it("has nothing to say when there was nothing to compare with", () => {
    expect(changeFrom(0, 0)).toBeNull();
    expect(changeFrom(500, 0)).toBeNull();
  });
  it("reports growth out of a loss as an increase", () => {
    expect(changeFrom(50, -100)).toBe(150);
    expect(changeFrom(-200, -100)).toBe(-100);
  });
});

describe("series", () => {
  it("puts a late-night sale on its Istanbul day", () => {
    const days = daySeries([income("2027-01-14T22:30:00Z", 250)], [], at("2027-01-15T09:00:00Z"));
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toMatchObject({ date: "2027-01-15", income: 250 });
  });
  it("lists six different months even on the 31st", () => {
    const months = monthSeries([], at("2027-03-31T09:00:00Z"));
    expect(months.map((m) => m.month)).toEqual(["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
  });
  it("nets expenses against income per month", () => {
    const months = monthSeries([income("2027-01-05T09:00:00Z"), expense("2027-01-06T09:00:00Z")], at("2027-01-15T09:00:00Z"));
    expect(months.at(-1)).toMatchObject({ income: 100, expense: 40, net: 60 });
  });
});

describe("categoryShares", () => {
  it("keeps the largest groups and folds the rest into one line", () => {
    const rows = ["Telefon", "Kılıf", "Şarj", "Cam", "Ekran", "Batarya", "Kablo"].map((category, i) => ({ category, count: 10 - i }));
    const shares = categoryShares(rows);
    expect(shares.map((s) => s.category)).toEqual(["Telefon", "Kılıf", "Şarj", "Cam", "Ekran", "Diğer"]);
    expect(shares.at(-1)?.count).toBe(9);
    expect(shares.reduce((sum, s) => sum + s.count, 0)).toBe(49);
  });
});

describe("greetingFor", () => {
  it("uses the clock in Istanbul", () => {
    expect(greetingFor(at("2027-01-15T04:30:00Z"))).toBe("Günaydın");
    expect(greetingFor(at("2027-01-15T19:30:00Z"))).toBe("İyi akşamlar");
  });
});

describe("buildShopOverview", () => {
  const now = at("2027-01-15T09:00:00Z");
  it("shows zeros, not sample figures, for a shop with no records", () => {
    const o = buildShopOverview(empty, "month", now);
    expect([o.income, o.expense, o.net, o.collected, o.openRepairs, o.receivable]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(o.days.every((d) => d.income === 0 && d.collected === 0)).toBe(true);
    expect(o.hasActivity).toBe(false);
    expect(o.todos).toEqual([]);
  });
  it("counts only repairs still in the shop as open", () => {
    const repairs = [
      { status: "RECEIVED", count: 2 }, { status: "READY", count: 1 }, { status: "WAITING_PART", count: 3 },
      { status: "DELIVERED", count: 40 }, { status: "CANCELED", count: 5 },
    ];
    const o = buildShopOverview({ ...empty, repairs }, "month", now);
    expect(o.openRepairs).toBe(6);
    expect(o.todos.map((t) => t.text)).toEqual(["1 cihaz teslime hazır", "3 cihaz parça bekliyor"]);
  });
  it("adds up the chosen period and compares it with the previous one", () => {
    const o = buildShopOverview({
      ...empty,
      transactions: [income("2027-01-15T08:00:00Z", 300), expense("2027-01-15T08:30:00Z", 100), income("2027-01-14T08:00:00Z", 200)],
      entries: [{ type: "CREDIT", amount: 75, createdAt: "2027-01-15T07:00:00Z" }, { type: "DEBIT", amount: 999, createdAt: "2027-01-15T07:00:00Z" }],
    }, "day", now);
    expect([o.income, o.expense, o.net, o.collected]).toEqual([300, 100, 200, 75]);
    expect(o.changes.income).toBe(50);
    expect(o.changes.collected).toBeNull();
  });
  it("leaves out branch transfers and instalment collections, which are not new sales", () => {
    const at15 = "2027-01-15T08:00:00Z";
    const o = buildShopOverview({
      ...empty,
      transactions: [
        income(at15, 300),
        { ...income(at15, 900), note: "[WHOLESALE][INTERNAL_SELL] Ref:1" },
        { ...expense(at15, 900), note: "[WHOLESALE][INTERNAL_BUY] Ref:1" },
        { ...income(at15, 100), note: "Taksit Tahsilatı - TKS-1 (Taksit #1)" },
      ],
    }, "day", now);
    expect([o.income, o.expense]).toEqual([300, 0]);
    expect(o.days.at(-1)?.income).toBe(300);
    expect(o.months.at(-1)?.income).toBe(300);
  });
  it("turns an open balance into a task and never reports a negative receivable as debt", () => {
    expect(buildShopOverview({ ...empty, debitTotal: 1500, creditTotal: 400 }, "month", now)).toMatchObject({ receivable: 1100 });
    expect(buildShopOverview({ ...empty, debitTotal: 100, creditTotal: 400 }, "month", now).todos).toEqual([]);
  });
});
