import { describe, expect, it } from "vitest";
import { recordStatusLabel, repairNoteText, transactionText } from "../lib/shop-labels";

describe("recordStatusLabel", () => {
  it("names stored codes in Turkish", () => {
    expect(recordStatusLabel("WAITING_PART")).toBe("Parça bekliyor");
    expect(recordStatusLabel("ON_ACCOUNT")).toBe("Veresiye");
  });
  it("says nothing for codes that carry no news, keeps unknown text readable", () => {
    expect(recordStatusLabel("OK")).toBe("");
    expect(recordStatusLabel(null)).toBe("");
    expect(recordStatusLabel("YENI_KOD")).toBe("YENI_KOD");
  });
});

describe("repairNoteText", () => {
  it("reads the technician's note out of the saved check list", () => {
    expect(repairNoteText('{"checklist":{"screen":"NA"},"note":"Ekran çizik"}')).toBe("Ekran çizik");
    expect(repairNoteText('{"checklist":{"screen":"NA"},"note":""}')).toBe("");
  });
  it("keeps plain notes and drops the empty dash", () => {
    expect(repairNoteText("Batarya şişmiş")).toBe("Batarya şişmiş");
    expect(repairNoteText("-")).toBe("");
    expect(repairNoteText(null)).toBe("");
  });
});

describe("transactionText", () => {
  it("does not call an expense a sale", () => {
    expect(transactionText({ type: "EXPENSE", transactionNo: "EXP-1", note: "[GİDER] Kira - Ocak" })).toBe("Kira - Ocak");
    expect(transactionText({ type: "EXPENSE", transactionNo: "EXP-2", note: null })).toBe("Gider, EXP-2");
  });
  it("names a sale by its receipt number, an instalment by its note", () => {
    expect(transactionText({ type: "INCOME", transactionNo: "POS-7", note: "" })).toBe("Satış, POS-7");
    expect(transactionText({ type: "INCOME", transactionNo: "TR-8", note: "Taksit Tahsilatı - MAN-1 (Taksit #2)" })).toBe("Taksit Tahsilatı - MAN-1 (Taksit #2)");
  });
  it("does not show the text the register writes by itself", () => {
    expect(transactionText({ type: "INCOME", transactionNo: "9", note: "Hizli satış checkout / relatedBuybackId:b1" })).toBe("Satış, 9");
  });
  it("drops stacked internal tags", () => {
    expect(transactionText({ type: "INCOME", transactionNo: "T", note: "[WHOLESALE][EXTERNAL_SALE] 12 adet" })).toBe("12 adet");
  });
});
