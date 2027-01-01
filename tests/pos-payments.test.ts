import { describe, expect, it } from "vitest";
import { resolvePayments, type PosPaymentLine } from "../lib/pos-payments";

const line = (method: PosPaymentLine["method"], amount: number): PosPaymentLine => ({ method, amount });

describe("resolvePayments", () => {
  it("tek yöntemle tam tutarı gönderir", () => {
    expect(resolvePayments(100, [], line("CASH", 100))).toEqual({ payments: [line("CASH", 100)] });
  });

  it("kalanı karşılayan seçili yöntemi son bacak olarak ekler", () => {
    expect(resolvePayments(13000, [line("CASH", 10000)], line("CREDIT_CARD", 3000))).toEqual({
      payments: [line("CASH", 10000), line("CREDIT_CARD", 3000)],
    });
  });

  it("eksik girilen tutarı tam tahsilat saymaz", () => {
    expect(resolvePayments(13000, [], line("CASH", 5000))).toHaveProperty("error");
  });

  it("sepet küçüldükten sonra fazla kalan ödemeyi reddeder", () => {
    expect(resolvePayments(50, [line("CASH", 100)], line("CASH", 0))).toHaveProperty("error");
  });

  it("kayan nokta artığını kuruşa yuvarlar", () => {
    expect(resolvePayments(0.1 + 0.2, [], line("CASH", 0.3))).toEqual({ payments: [line("CASH", 0.3)] });
  });

  it("sıfır tutarlı satışı reddeder", () => {
    expect(resolvePayments(0, [], line("CASH", 0))).toHaveProperty("error");
  });
});
