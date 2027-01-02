import { describe, expect, it } from "vitest";
import { pdfText } from "../lib/pdf-text";

describe("pdfText", () => {
  it("replaces only the letters the built-in PDF font cannot draw", () => {
    expect(pdfText("Müşteri İmzası: Çağrı Şık")).toBe("Müsteri Imzasi: Çagri Sik");
  });
  it("writes numbers the Turkish way", () => {
    expect(pdfText(1234.5)).toBe("1.234,5");
  });
});
