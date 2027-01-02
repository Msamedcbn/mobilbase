import { describe, expect, it } from "vitest";
import { installmentDueDates } from "@/lib/installment-dates";

describe("installmentDueDates", () => {
  it("ay sonunda başlayan planda her aya bir taksit düşer", () => {
    expect(installmentDueDates("2027-01-31", 4)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });
  it("yıl geçişinde gün değişmez", () => {
    expect(installmentDueDates("2026-11-15", 3)).toEqual(["2026-11-15", "2026-12-15", "2027-01-15"]);
  });
});
