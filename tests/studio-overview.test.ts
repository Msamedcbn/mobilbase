import { describe, expect, it } from "vitest";
import { openCharges, type BillingLedgerEntry } from "@/lib/studio-finance";
import { collectCharge, ledgerPatch } from "@/lib/studio-ledger";
import { buildTodos, licenceCalendar, monthPayments, ticketWaitDays, toFirm } from "@/lib/studio-overview";

const TODAY = "2027-01-15";
const firm = (id: string, meta: Record<string, unknown>) =>
  toFirm({ id, fullName: `Firma ${id}`, phone: "0532", email: null, notes: JSON.stringify({ isSaaS: true, leadStatus: "WON", ...meta }) });
const charge = (id: string, amount: number, dueDate: string, extra = {}) => ({
  id, type: "CHARGE", category: "LICENSE", amount, description: "Lisans", date: "2026-12-01", dueDate, status: "UNPAID", ...extra,
});
const collection = (id: string, amount: number, date: string) => ({
  id, type: "COLLECTION", category: "LICENSE", amount, description: "Tahsilat", date, status: "PAID",
});

describe("collectCharge", () => {
  it("closes the charge and records only what was still owed", () => {
    const ledger = [charge("c1", 1200, "2027-01-10"), collection("t1", 500, "2026-12-20")] as BillingLedgerEntry[];
    const next = collectCharge(ledger, "c1", TODAY, "Samed");
    expect(openCharges(next, TODAY)).toEqual([]);
    const added = next.find((e) => e.type === "COLLECTION" && e.id !== "t1");
    expect(added).toMatchObject({ amount: 700, date: TODAY, createdBy: "Samed" });
  });
  it("leaves the ledger alone when the charge is already settled", () => {
    const ledger = [charge("c1", 500, "2027-01-10"), collection("t1", 500, "2027-01-02")] as BillingLedgerEntry[];
    expect(collectCharge(ledger, "c1", TODAY, "Samed")).toBe(ledger);
  });
});

describe("ledgerPatch", () => {
  it("sends only the id of untouched rows so newer server values survive", () => {
    const a = charge("a", 100, TODAY) as BillingLedgerEntry;
    const b = charge("b", 200, TODAY) as BillingLedgerEntry;
    const changed = { ...b, amount: 250 };
    expect(ledgerPatch([a, b], [a, changed])).toEqual([{ id: "a" }, changed]);
  });
});

describe("ticketWaitDays", () => {
  const ticket = (status: string, messages: unknown[]) => firm("1", { tickets: [{ id: "t", title: "x", status, messages }] }).meta.tickets[0];
  it("counts from the shop's first unanswered message", () => {
    const t = ticket("OPEN", [
      { sender: "Tenant", body: "a", date: "2027-01-01" },
      { sender: "Admin", body: "b", date: "2027-01-02" },
      { sender: "Tenant", body: "c", date: "2027-01-10" },
      { sender: "Tenant", body: "d", date: "2027-01-14" },
    ]);
    expect(ticketWaitDays(t, TODAY)).toBe(5);
  });
  it("is null when we answered last or the ticket is closed", () => {
    expect(ticketWaitDays(ticket("IN_PROGRESS", [{ sender: "Admin", body: "b", date: "2027-01-02" }]), TODAY)).toBeNull();
    expect(ticketWaitDays(ticket("RESOLVED", [{ sender: "Tenant", body: "b", date: "2027-01-02" }]), TODAY)).toBeNull();
  });
});

describe("buildTodos", () => {
  it("lists overdue money, ending licences, waiting tickets, trials and due tasks", () => {
    const todos = buildTodos([
      firm("late", { licenseEnd: "2027-08-01", billingLedger: [charge("c", 5100, "2027-01-09")] }),
      firm("ending", { licenseEnd: "2027-01-19" }),
      firm("ticket", { licenseEnd: "2027-09-01", tickets: [{ id: "t9", title: "Yazıcı", status: "OPEN", messages: [{ sender: "Tenant", body: "a", date: "2027-01-13" }] }] }),
      firm("trial", { leadStatus: "TRIAL_ACTIVE", isTrial: true, trialExpiresAt: "2027-01-20T09:00:00Z" }),
      firm("task", { leadStatus: "LEAD", crmTasks: [{ id: "g", title: "Demo ara", dueDate: TODAY, status: "OPEN" }] }),
      firm("calm", { licenseEnd: "2027-12-01" }),
    ], TODAY);
    expect(todos.map((t) => [t.firmId, t.kind])).toEqual([
      ["late", "payment"], ["ticket", "ticket"], ["ending", "licence"], ["task", "task"], ["trial", "trial"],
    ]);
    expect(todos[0]).toMatchObject({ big: "6 gün", small: "gecikti", tone: "red" });
  });
  it("does not ask to extend a subscription that renews itself", () => {
    const meta = { licenseEnd: "2027-01-18", polarSubscriptionId: "s", polarSubscriptionStatus: "active" };
    expect(buildTodos([firm("s", meta)], TODAY)).toEqual([]);
    expect(buildTodos([firm("s", { ...meta, polarCancelAtPeriodEnd: true })], TODAY)).toHaveLength(1);
  });
  it("keeps frozen firms out of licence reminders but still shows their debt", () => {
    const todos = buildTodos([firm("f", { isFrozen: true, licenseEnd: "2027-01-10", billingLedger: [charge("c", 500, "2027-01-01")] })], TODAY);
    expect(todos.map((t) => t.kind)).toEqual(["payment"]);
  });
});

describe("monthPayments", () => {
  it("splits the month into paid, not yet due and overdue", () => {
    const firms = [
      firm("a", { billingLedger: [charge("p", 500, "2027-01-05", { status: "PAID" }), collection("t", 500, "2027-01-05"), charge("n", 300, "2027-01-28")] }),
      firm("b", { billingLedger: [charge("o", 900, "2026-11-28"), charge("later", 700, "2027-03-01")] }),
    ];
    expect(monthPayments(firms, TODAY)).toEqual({ paid: 500, upcoming: 300, overdue: 900, total: 1700 });
  });
});

describe("licenceCalendar", () => {
  it("orders lanes by nearest end and marks the next due date", () => {
    const { lanes, months } = licenceCalendar([
      firm("far", { licenseEnd: "2028-01-01" }),
      firm("near", { licenseEnd: "2027-01-25", billingLedger: [charge("c", 100, "2027-01-20")] }),
      firm("gone", { licenseEnd: "2026-12-25" }),
      firm("lead", { leadStatus: "LEAD" }),
    ], TODAY);
    expect(lanes.map((l) => l.firm.id)).toEqual(["near", "far"]);
    expect(lanes[0].duePct).toBeGreaterThan(0);
    expect(lanes[1]).toMatchObject({ endPct: 100, duePct: null });
    expect(months[0]).toEqual({ label: "Bugün", pct: 0 });
    expect(months[1].label).toBe("Şubat");
  });
});
