import { beforeEach, describe, expect, it, vi } from "vitest";

// Gerçek route kodu, bellekteki yerel depo üzerinde çalışır; yalnızca dosya ve oturum taklit edilir.
let store: any;
const session = { user: { userId: "owner", fullName: "Platform Sahibi", email: "o@x.test", role: "PLATFORM_OWNER" } };

vi.mock("@/lib/runtime-mode", () => ({ isDbDisabledMode: () => true }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/local-store", () => ({
  readLocalStore: async () => structuredClone(store),
  writeLocalStore: async (next: any) => {
    store = structuredClone(next);
  },
  localId: (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2)}`,
}));
vi.mock("@/lib/auth", () => ({
  requireRole: (roles: string[]) =>
    roles.includes(session.user.role)
      ? { error: null, user: session.user }
      : { error: new Response("{}", { status: 403 }), user: null },
}));

const json = (body: unknown) => new Request("http://x.test", { method: "POST", body: JSON.stringify(body) });
const params = { params: { id: "firm-1" } };
const notes = () => JSON.parse(store.customers[0].notes);

beforeEach(() => {
  session.user.role = "PLATFORM_OWNER";
  store = {
    customers: [
      {
        id: "firm-1",
        fullName: "Kadıköy GSM",
        phone: "0216",
        email: "k@x.test",
        notes: JSON.stringify({
          isSaaS: true,
          plan: "Pro",
          licenseEnd: "2027-05-01",
          isTrial: false,
          polarSubscriptionId: "sub_1",
          billingLedger: [{ id: "b1", type: "CHARGE", amount: 100, dueDate: "2026-02-01", status: "PAID", description: "Lisans" }],
        }),
      },
      { id: "retail-1", fullName: "Perakende müşteri", phone: "0555", email: null, notes: "arkadaşı getirdi" },
    ],
    users: [
      { id: "u1", fullName: "Ayşe", email: "k@x.test", role: "MANAGER", tenantId: "firm-1", isActive: true },
      { id: "u2", fullName: "Ayrılan", email: "eski@x.test", role: "CASHIER", tenantId: "firm-1", isActive: false },
    ],
    studioAuditLogs: [],
  };
});

describe("PUT /api/studio/customers/[id]", () => {
  const put = async (body: unknown, target = params) =>
    (await import("../app/api/studio/customers/[id]/route")).PUT(json(body), target);

  it("keeps everything the screen did not send", async () => {
    const res = await put({ saasMetadata: { plan: "Lite" } });
    expect(res.status).toBe(200);
    expect(notes()).toMatchObject({ plan: "Lite", licenseEnd: "2027-05-01", polarSubscriptionId: "sub_1", isTrial: false });
    expect(notes().billingLedger[0]).toMatchObject({ dueDate: "2026-02-01", status: "PAID" });
  });

  it("writes licence changes to the audit log with the signed-in person", async () => {
    await put({ saasMetadata: { licenseEnd: "2028-05-01" } });
    expect(store.studioAuditLogs).toHaveLength(1);
    expect(store.studioAuditLogs[0]).toMatchObject({ actor: "Platform Sahibi", action: "LICENSE_CHANGED", targetId: "firm-1" });
  });

  it("ends the trial when a licence is sold, so the firm is not locked out on the trial date", async () => {
    store.customers[0].notes = JSON.stringify({ isSaaS: true, isTrial: true, trialExpiresAt: "2027-01-05", leadStatus: "TRIAL_ACTIVE" });
    await put({ saasMetadata: { licenseEnd: "2028-01-01" }, actionType: "QUICK_EXTEND", reason: "yıllık satış" });
    expect(notes()).toMatchObject({ isTrial: false, leadStatus: "WON", licenseEnd: "2028-01-01" });
  });

  it("does not turn a shop's retail customer into a firm", async () => {
    const res = await put({ saasMetadata: { plan: "Pro" } }, { params: { id: "retail-1" } });
    expect(res.status).toBe(404);
    expect(store.customers[1].notes).toBe("arkadaşı getirdi");
  });

  it("refuses a read-only team member", async () => {
    session.user.role = "STUDIO_OPERATOR";
    expect((await put({ saasMetadata: { plan: "Lite" } })).status).toBe(403);
  });
});

describe("POST /api/studio/customers", () => {
  const firm = { fullName: "Yeni Firma", phone: "0212", email: "yeni@x.test", initialPassword: "deneme-123", notes: "{}" };
  const post = async (body: unknown) => (await import("../app/api/studio/customers/route")).POST(json(body));

  it("refuses to give a firm user the platform owner role", async () => {
    const res = await post({ ...firm, initialUserRole: "PLATFORM_OWNER" });
    expect(res.status).toBe(400);
    expect(store.customers).toHaveLength(2);
  });

  it("refuses an email that already belongs to another user and leaves that user alone", async () => {
    const res = await post({ ...firm, email: "K@x.test" });
    expect(res.status).toBe(409);
    expect(store.customers).toHaveLength(2);
    expect(store.users[0].tenantId).toBe("firm-1");
  });

  it("creates the firm with its first user", async () => {
    expect((await post({ ...firm, initialUserRole: "ADMIN" })).status).toBe(201);
    expect(store.users.at(-1)).toMatchObject({ email: "yeni@x.test", role: "ADMIN", tenantId: store.customers[0].id });
  });
});

describe("freeze and unfreeze", () => {
  const act = async (action: string) =>
    (await import("../app/api/studio/customers/[id]/tenant-admin/route")).POST(json({ action, reason: "ödeme gelmedi" }), params);

  it("does not bring back a user the shop had closed before the freeze", async () => {
    await act("FREEZE");
    expect(notes().isFrozen).toBe(true);
    expect(store.users.map((u: any) => u.isActive)).toEqual([false, false]);
    await act("UNFREEZE");
    expect(notes().isFrozen).toBe(false);
    expect(store.users.map((u: any) => u.isActive)).toEqual([true, false]);
  });
});

describe("shop support ticket", () => {
  it("adds the ticket without writing made-up licence data", async () => {
    vi.doMock("@/lib/tenant-guard", () => ({ requireTenant: () => ({ error: null, ctx: { tenantId: "firm-1" } }) }));
    const { POST } = await import("../app/api/tenant/tickets/route");
    const res = await POST(json({ title: "Yazıcı", category: "bug", message: "çalışmıyor" }));
    expect(res.status).toBe(200);
    expect(notes().tickets[0]).toMatchObject({ title: "Yazıcı", category: "BUG", status: "OPEN" });
    expect(notes()).not.toHaveProperty("smsQuota");
    expect(notes()).not.toHaveProperty("leadHistory");
  });
});

describe("CRM task", () => {
  it("does not overwrite the notes of a retail customer", async () => {
    const { POST } = await import("../app/api/studio/crm/tasks/route");
    const res = await POST(json({ tenantId: "retail-1", title: "Ara" }));
    expect(res.status).toBe(404);
    expect(store.customers[1].notes).toBe("arkadaşı getirdi");
  });
});

describe("invoice email", () => {
  it("says so when the mail service is not configured instead of pretending", async () => {
    vi.stubEnv("MAILTRAP_API_TOKEN", "");
    const { POST } = await import("../app/api/studio/customers/[id]/invoice-email/route");
    const res = await POST(json({ entryId: "b1" }), params);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("E-posta servisi ayarlı değil");
  });
});

describe("team member", () => {
  it("can be closed by the platform owner and only if they are a team member", async () => {
    store.users.push({ id: "op", fullName: "Ekip Üyesi", email: "op@x.test", role: "STUDIO_OPERATOR", isActive: true });
    const { PATCH } = await import("../app/api/studio/team/route");
    expect((await PATCH(json({ id: "op", isActive: false }))).status).toBe(200);
    expect(store.users.at(-1).isActive).toBe(false);
    expect((await PATCH(json({ id: "u1", isActive: false }))).status).toBe(404);
  });
});

describe("firm activity", () => {
  it("reports real branches, last income and 30-day counts for that firm only", async () => {
    const now = Date.now();
    const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
    store.branches = [
      { id: "br1", tenantId: "firm-1", name: "Merkez" },
      { id: "br9", tenantId: "other", name: "Başka" },
    ];
    store.transactions = [
      { id: "1", tenantId: "firm-1", branchId: "br1", type: "INCOME", createdAt: at(2) },
      { id: "2", tenantId: "firm-1", branchId: "br1", type: "INCOME", createdAt: at(45) },
      { id: "3", tenantId: "firm-1", branchId: "br1", type: "EXPENSE", createdAt: at(1) },
      { id: "4", tenantId: "other", branchId: "br9", type: "INCOME", createdAt: at(1) },
    ];
    const { GET } = await import("../app/api/studio/customers/[id]/activity/route");
    const body = await (await GET(new Request("http://x.test"), params)).json();
    expect(body.branches).toEqual([{ id: "br1", name: "Merkez", lastIncomeAt: at(2) }]);
    expect(body.incomeLast30).toBe(1);
    expect(body.userCount).toBe(1);
  });
});

describe("finance reports", () => {
  const report = async (query = "") =>
    (await import("../app/api/studio/reports/route")).GET(new Request(`http://x.test/api/studio/reports${query}`));
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

  beforeEach(() => {
    store.resellerPricing = { Lite: 750, Service: 990, Pro: 1500, Enterprise: 3500, freeBranchLimit: 5, branchSurchargePrice: 150, addons: { annualDiscountPct: 15 } };
    store.customers[0].notes = JSON.stringify({
      isSaaS: true,
      plan: "VibeGSM",
      licenseEnd: day(20),
      billingLedger: [
        { id: "c1", type: "CHARGE", amount: 1000, date: day(-40), dueDate: day(-10), description: "Ağustos; şube" },
        { id: "p1", type: "COLLECTION", amount: 400, date: day(-5) },
        { id: "c2", type: "CHARGE", amount: 300, date: day(-1), dueDate: day(3) },
      ],
    });
  });

  it("lists what is really left to pay", async () => {
    const body = await (await report()).json();
    expect(body.kpis.overdueAmount).toBe(600);
    expect(body.dueBuckets.overdue).toMatchObject([{ id: "c1", remaining: 600, tenantName: "Kadıköy GSM" }]);
    expect(body.dueBuckets.dueIn7.map((e: any) => e.id)).toEqual(["c2"]);
  });

  it("writes a csv that Excel opens with Turkish letters and quoted text", async () => {
    const res = await report("?format=csv&type=due");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("Durum;Firma;Tür;Açıklama;Son ödeme;Kalan tutar");
    expect(text).toContain('Vadesi geçti;"Kadıköy GSM";Lisans;"Ağustos; şube"');
  });

  it("does not let a description start a spreadsheet formula", async () => {
    store.customers[0].fullName = "=HYPERLINK(1)";
    expect(await (await report("?format=csv&type=due")).text()).toContain("\"'=HYPERLINK(1)\"");
  });
});

describe("pricing history", () => {
  it("records the signed-in person, not the name sent by the page", async () => {
    const { PUT } = await import("../app/api/studio/pricing/route");
    const res = await PUT(json({ Lite: 1, Service: 2, Pro: 3, Enterprise: 4, freeBranchLimit: 5, branchSurchargePrice: 6, actor: "StudioAdmin" }));
    expect((await res.json()).history[0].createdBy).toBe("Platform Sahibi");
  });
});

describe("POST /api/studio/users/tenant-fix", () => {
  const load = () => import("../app/api/studio/users/tenant-fix/route");

  it("never links a user to a shop's retail customer", async () => {
    store.customers[1].email = "yeni@x.test";
    store.users.push({ id: "u9", fullName: "Yeni", email: "yeni@x.test", role: "MANAGER", tenantId: null, isActive: true });
    const { POST, GET } = await load();

    expect((await (await GET()).json()).tenants.map((t: any) => t.id)).toEqual(["firm-1"]);
    expect(await (await POST(json({ auto: true }))).json()).toMatchObject({ fixed: 0, unresolved: 1 });
    expect((await POST(json({ userId: "u9", tenantId: "retail-1" }))).status).toBe(404);
    expect(store.users.at(-1).tenantId).toBeNull();

    expect((await POST(json({ userId: "u9", tenantId: "firm-1" }))).status).toBe(200);
    expect(store.users.at(-1).tenantId).toBe("firm-1");
  });
});
