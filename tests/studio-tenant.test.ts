import { describe, expect, it } from "vitest";
import {
  describeTenantChanges,
  extendLicense,
  firmStatus,
  leadStage,
  mergeTenantMetadata,
  monthlyRevenue,
  readTenantMeta,
} from "../lib/studio-tenant";

const TODAY = "2027-01-01";
const pricing = {
  Lite: 750,
  Service: 990,
  Pro: 1500,
  Enterprise: 3500,
  freeBranchLimit: 5,
  branchSurchargePrice: 150,
  addons: { annualDiscountPct: 15 },
};

describe("mergeTenantMetadata", () => {
  const stored = {
    isSaaS: true,
    plan: "Pro",
    isFrozen: true,
    isTrial: false,
    trialExpiresAt: "2026-06-01",
    polarSubscriptionId: "sub_1",
    taxNumber: "123",
    modules: { pos: true, repairs: true, accounting: true },
    billingLedger: [
      { id: "b1", type: "CHARGE", amount: 100, dueDate: "2026-02-01", status: "PAID", description: "Lisans" },
      { id: "b2", type: "CHARGE", amount: 50, dueDate: "2026-03-01", status: "UNPAID" },
    ],
    tickets: [{ id: "t1", title: "Yazıcı", priority: "HIGH", messages: [{ sender: "Tenant", body: "a" }] }],
  };

  it("keeps stored fields the client did not send", () => {
    const next = mergeTenantMetadata(stored, { plan: "Lite" });
    expect(next.plan).toBe("Lite");
    expect(next.taxNumber).toBe("123");
    expect(next.polarSubscriptionId).toBe("sub_1");
  });

  it("ignores attempts to change frozen, trial and subscription fields", () => {
    const next = mergeTenantMetadata(stored, {
      isFrozen: false,
      isTrial: true,
      trialExpiresAt: "2030-01-01",
      polarSubscriptionId: "x",
      polarSomethingNew: "x",
    });
    expect(next.isFrozen).toBe(true);
    expect(next.isTrial).toBe(false);
    expect(next.trialExpiresAt).toBe("2026-06-01");
    expect(next.polarSubscriptionId).toBe("sub_1");
    expect(next).not.toHaveProperty("polarSomethingNew");
  });

  it("keeps due date and status of a ledger entry sent without them", () => {
    const next = mergeTenantMetadata(stored, {
      billingLedger: [
        { id: "b1", type: "CHARGE", amount: 100, description: "Yeni açıklama" },
        { id: "b2", type: "CHARGE", amount: 50 },
      ],
    });
    expect(next.billingLedger).toEqual([
      { id: "b1", type: "CHARGE", amount: 100, dueDate: "2026-02-01", status: "PAID", description: "Yeni açıklama" },
      { id: "b2", type: "CHARGE", amount: 50, dueDate: "2026-03-01", status: "UNPAID" },
    ]);
  });

  it("does not mix up old ledger rows that were stored without an id", () => {
    const old = { billingLedger: [{ type: "CHARGE", amount: 10 }, { type: "CHARGE", amount: 20 }] };
    const shown = readTenantMeta(JSON.stringify({ isSaaS: true, ...old })).billingLedger;
    expect(new Set(shown.map((e) => e.id)).size).toBe(2);
    const next = mergeTenantMetadata(old, { billingLedger: shown.map((e) => ({ id: e.id })) });
    expect((next.billingLedger as any[]).map((e) => e.amount)).toEqual([10, 20]);
  });

  it("treats an entry left out of the sent list as deleted", () => {
    const next = mergeTenantMetadata(stored, { billingLedger: [{ id: "b2" }] });
    expect((next.billingLedger as any[]).map((e) => e.id)).toEqual(["b2"]);
  });

  it("never drops a subscription payment recorded by the payment provider", () => {
    const withPolar = { ...stored, billingLedger: [...stored.billingLedger, { id: "polar-pay-9", type: "COLLECTION", amount: 500 }] };
    const next = mergeTenantMetadata(withPolar, { billingLedger: [{ id: "b2" }] });
    expect((next.billingLedger as any[]).map((e) => e.id)).toEqual(["b2", "polar-pay-9"]);
  });

  it("keeps tickets and messages that arrived after the screen was opened", () => {
    const live = {
      ...stored,
      tickets: [
        { id: "t2", title: "Yeni talep", messages: [] },
        { id: "t1", title: "Yazıcı", messages: [{ sender: "Tenant", body: "a" }, { sender: "Tenant", body: "hâlâ bozuk" }] },
      ],
    };
    const next = mergeTenantMetadata(live, {
      tickets: [{ id: "t1", messages: [{ sender: "Tenant", body: "a" }, { sender: "Admin", body: "bakıyoruz" }] }],
    });
    expect((next.tickets as any[]).map((t) => t.id)).toEqual(["t2", "t1"]);
    expect((next.tickets as any[])[1].messages.map((m: any) => m.body)).toEqual(["a", "hâlâ bozuk", "bakıyoruz"]);
  });

  it("accepts the same answer written twice", () => {
    const live = { ...stored, tickets: [{ id: "t1", messages: [{ sender: "Admin", body: "tamam" }] }] };
    const next = mergeTenantMetadata(live, {
      tickets: [{ id: "t1", messages: [{ sender: "Admin", body: "tamam" }, { sender: "Admin", body: "tamam" }] }],
    });
    expect((next.tickets as any[])[0].messages).toHaveLength(2);
  });

  it("keeps unknown ticket fields and unknown modules", () => {
    const next = mergeTenantMetadata(stored, { tickets: [{ id: "t1", status: "RESOLVED" }], modules: { pos: false } });
    expect((next.tickets as any[])[0]).toMatchObject({ priority: "HIGH", status: "RESOLVED", title: "Yazıcı" });
    expect(next.modules).toEqual({ pos: false, repairs: true, accounting: true });
  });
});

describe("readTenantMeta", () => {
  it("does not invent tickets, invoices or history for a firm without notes", () => {
    const meta = readTenantMeta(null);
    expect(meta.tickets).toEqual([]);
    expect(meta.billingLedger).toEqual([]);
    expect(meta.leadHistory).toEqual([]);
    expect(meta.licenseEnd).toBe("");
  });

  it("reads the date part of trial licence timestamps", () => {
    const meta = readTenantMeta(JSON.stringify({ isSaaS: true, licenseEnd: "2027-01-10T08:00:00.000Z" }));
    expect(meta.licenseEnd).toBe("2027-01-10");
  });
});

describe("firmStatus", () => {
  const won = { leadStatus: "WON", licenseEnd: "2027-12-31" };
  it.each([
    ["frozen wins over expired", { ...won, isFrozen: true, licenseEnd: "2026-01-01" }, "FROZEN"],
    ["expired wins over trial", { ...won, isTrial: true, trialExpiresAt: "2026-12-31" }, "EXPIRED"],
    ["running trial", { leadStatus: "TRIAL_ACTIVE", isTrial: true, trialExpiresAt: "2027-01-05T10:00:00Z" }, "TRIAL"],
    ["last valid day still counts", { ...won, licenseEnd: TODAY }, "ENDING"],
    ["ends in 30 days", { ...won, licenseEnd: "2027-01-31" }, "ENDING"],
    ["ends in 31 days", { ...won, licenseEnd: "2027-02-01" }, "ACTIVE"],
    ["not a customer yet", { leadStatus: "OFFER_SENT", licenseEnd: "2027-12-31" }, "LEAD"],
  ])("%s", (_name, meta, expected) => {
    expect(firmStatus(readTenantMeta(JSON.stringify({ isSaaS: true, ...meta })), TODAY)).toBe(expected);
  });
});

describe("leadStage", () => {
  it("places trial sign-ups at the negotiation stage", () => {
    expect(leadStage(readTenantMeta(JSON.stringify({ isSaaS: true, leadStatus: "TRIAL_ACTIVE", isTrial: true })))).toBe("NEGOTIATION");
  });
  it("treats a licensed firm without a stage as won", () => {
    expect(leadStage(readTenantMeta(JSON.stringify({ isSaaS: true, licenseEnd: "2027-05-01" })))).toBe("WON");
  });
});

describe("monthlyRevenue", () => {
  const meta = (x: object) => readTenantMeta(JSON.stringify({ isSaaS: true, leadStatus: "WON", plan: "Pro", branchLimit: 7, licenseEnd: "2027-12-31", ...x }));

  it("uses plan price and extra branches for manually managed firms", () => {
    expect(monthlyRevenue(meta({}), pricing, TODAY)).toBe(1800);
  });
  it("does not guess a price for a firm without a plan", () => {
    expect(monthlyRevenue(meta({ plan: "" }), pricing, TODAY)).toBe(0);
  });
  it("prices the live single plan at its public price", () => {
    expect(extendLicense({ plan: "VibeGSM", branchLimit: 9, licenseEnd: "" }, pricing, TODAY).amount).toBe(3570);
  });
  it("uses the real subscription price for monthly and annual subscribers", () => {
    const sub = { plan: "VibeGSM", polarSubscriptionId: "s", polarSubscriptionStatus: "active" };
    expect(monthlyRevenue(meta({ ...sub, polarProductName: "VibeGSM Aylık" }), pricing, TODAY)).toBe(350);
    expect(monthlyRevenue(meta({ ...sub, polarProductName: "VibeGSM Yıllık" }), pricing, TODAY)).toBe(297.5);
  });
  it("recognises an annual subscriber by the last payment when the product name does not say so", () => {
    const annual = meta({
      plan: "VibeGSM", polarSubscriptionId: "s", polarProductName: "VibeGSM",
      billingLedger: [{ id: "polar-pay-1", type: "COLLECTION", amount: 5100, date: "2026-12-01" }],
    });
    expect(monthlyRevenue(annual, pricing, TODAY)).toBe(297.5);
  });
  it.each([
    ["frozen", { isFrozen: true }],
    ["expired", { licenseEnd: "2026-12-31" }],
    ["trial", { isTrial: true, trialExpiresAt: "2027-01-10" }],
    ["lead", { leadStatus: "LEAD" }],
  ])("counts nothing for a %s firm", (_name, extra) => {
    expect(monthlyRevenue(meta(extra), pricing, TODAY)).toBe(0);
  });
});

describe("extendLicense", () => {
  it("adds a calendar year to a running licence with the annual discount", () => {
    expect(extendLicense({ plan: "Pro", branchLimit: 1, licenseEnd: "2027-03-15" }, pricing, TODAY)).toEqual({
      licenseEnd: "2028-03-15",
      amount: 15300,
      discountPct: 15,
    });
  });
  it("starts from today when the licence has already ended", () => {
    expect(extendLicense({ plan: "Pro", branchLimit: 1, licenseEnd: "2026-03-15" }, pricing, TODAY).licenseEnd).toBe("2028-01-01");
  });
  it("lands on 28 February when extending from a leap day", () => {
    expect(extendLicense({ plan: "Pro", branchLimit: 1, licenseEnd: "2028-02-29" }, pricing, TODAY).licenseEnd).toBe("2029-02-28");
  });
});

describe("describeTenantChanges", () => {
  const before = {
    plan: "Pro", licenseEnd: "2027-01-10", branchLimit: 2, modules: { pos: true, stock: true },
    billingLedger: [{ id: "b1", type: "CHARGE", amount: 100, description: "Lisans", status: "UNPAID" }],
  };
  it("reports nothing when nothing changed", () => {
    expect(describeTenantChanges(before, { ...before })).toEqual([]);
  });
  it("names licence, module and ledger changes in plain words", () => {
    const changes = describeTenantChanges(before, {
      ...before,
      licenseEnd: "2028-01-10",
      modules: { pos: true, stock: false },
      billingLedger: [
        { id: "b1", type: "CHARGE", amount: 100, description: "Lisans", status: "PAID" },
        { id: "b2", type: "COLLECTION", amount: 100, description: "Havale" },
      ],
    });
    expect(changes.map((c) => c.action)).toEqual(["LICENSE_CHANGED", "MODULES_CHANGED", "LEDGER_UPDATED", "LEDGER_ADDED"]);
    expect(changes[0].detail).toBe("Lisans bitişi: 2027-01-10 yerine 2028-01-10");
    expect(changes[1].detail).toBe("Kapatılan modül: Stok");
    expect(changes[3].detail).toBe("Tahsilat eklendi: Havale, 100 TL");
  });
  it("treats a module without a record as open, like the shop panel does", () => {
    const noRecord = { ...before, modules: {} };
    expect(describeTenantChanges(noRecord, { ...before, modules: { buyback: false } }).map((c) => c.detail)).toEqual([
      "Kapatılan modül: İkinci el alım",
    ]);
    expect(describeTenantChanges(noRecord, { ...before, modules: { pos: true } })).toEqual([]);
  });
  it("records a deleted ledger entry with its amount", () => {
    expect(describeTenantChanges(before, { ...before, billingLedger: [] })).toEqual([
      { action: "LEDGER_REMOVED", targetType: "LEDGER", detail: "Borç silindi: Lisans, 100 TL" },
    ]);
  });
});
