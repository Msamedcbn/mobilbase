import { beforeEach, describe, expect, it, vi } from "vitest";

// Gerçek kod bellekteki depo üzerinde çalışır; yalnızca dosya, veritabanı ve oturum taklit edilir.
let store: any;
let demo = true;
const db: any = {};
const OWN = { userId: "u1", fullName: "Ayşe", email: "a@x.test", role: "MANAGER", tenantId: "shop-1" };
const session = { user: OWN };

vi.mock("@/lib/runtime-mode", () => ({ isDbDisabledMode: () => demo }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/local-store", () => ({ readLocalStore: async () => structuredClone(store), writeLocalStore: async (next: any) => { store = next; }, localId: (p: string) => `${p}-new` }));
vi.mock("@/lib/feature-flags", () => ({ isEArchiveEnabled: () => true, requireFeature: () => null }));
vi.mock("@/lib/auth", () => ({
  requireRole: () => ({ error: null, user: session.user }),
  getSessionUser: () => session.user,
  getEffectiveTenantId: async () => session.user.tenantId,
}));

vi.mock("@/lib/audit", () => ({ writeAuditLog: async () => {} }));

beforeEach(() => {
  demo = true;
  session.user = OWN;
  for (const key of Object.keys(db)) delete db[key];
  store = {
    customers: [
      { id: "shop-1", fullName: "Kadıköy GSM", notes: "{}" },
      { id: "shop-2", fullName: "Rakip GSM", notes: "{}" },
      { id: "c1", fullName: "Bizim müşteri", phone: "0555", tenantId: "shop-1" },
      { id: "c2", fullName: "Rakibin müşterisi", phone: "0544", tenantId: "shop-2" },
    ],
    devices: [{ id: "d1", brand: "Apple", model: "iPhone 13" }],
    buybacks: [
      { id: "b1", customerId: "c1", deviceId: "d1", offeredPrice: 100, agreedPrice: null, status: "DRAFT", createdAt: "2026-12-01T10:00:00Z" },
      { id: "b2", customerId: "c2", deviceId: "d1", offeredPrice: 200, agreedPrice: null, status: "DRAFT", createdAt: "2026-12-02T10:00:00Z" },
    ],
    stockItems: [
      { id: "s1", tenantId: "shop-1", name: "Kılıf", sku: "K1", quantity: 1, minThreshold: 3, isActive: true, isCatalog: false },
      { id: "s2", tenantId: "shop-2", name: "Cam", sku: "C1", quantity: 0, minThreshold: 3, isActive: true, isCatalog: false },
    ],
    accountEntries: [
      { id: "e1", customerId: "c1", type: "DEBIT", amount: 500, dueDate: "2026-12-30" },
      { id: "e2", customerId: "c1", type: "CREDIT", amount: 200, dueDate: null },
      { id: "e3", customerId: "c2", type: "DEBIT", amount: 900, dueDate: "2026-12-30" },
    ],
    installmentSales: [],
  };
});

describe("ikinci el listesi", () => {
  const list = async () => (await import("../lib/shop-records")).listBuybackDeals("shop-1");

  it("shows only the shop's own deals", async () => {
    expect((await list()).map((d) => d.id)).toEqual(["b1"]);
  });

  it("asks the database only for the shop's own deals", async () => {
    demo = false;
    db.buybackDeal = { findMany: vi.fn(async () => []) };
    await list();
    expect(db.buybackDeal.findMany.mock.calls[0][0].where).toEqual({ customer: { tenantId: "shop-1" } });
  });
});

describe("servis ücret özeti", () => {
  const get = async (uuid?: string, extra = "") =>
    (await import("../app/api/invoices/e-archive/mock-pdf/route")).GET(
      new Request(`http://x.test/api?${uuid ? `uuid=${uuid}` : ""}${extra}`) as any,
    );
  const invoice = {
    id: "inv-1",
    invoiceNo: "INV-77",
    tenantId: "shop-1",
    repairRecordId: "rep-1",
    totalAmount: 1200,
    issuedAt: new Date("2026-12-31T22:30:00Z"),
    customer: { fullName: "Ali <b>Kaya</b>", phone: "0555" },
    tenant: { fullName: "Kadıköy GSM" },
  };

  beforeEach(() => {
    demo = false;
    db.invoice = {
      findUnique: async ({ where }: any) => (where.id === "inv-1" ? invoice : null),
      findFirst: async () => invoice,
    };
  });

  it("never falls back to somebody else's invoice", async () => {
    expect((await get("yok")).status).toBe(404);
    expect((await get()).status).toBe(404);
  });

  it("shows the real shop, customer and amount without claiming tax approval", async () => {
    const html = await (await get("inv-1")).text();
    expect(html).toContain("Kadıköy GSM");
    expect(html).toContain("1.200,00 TL");
    expect(html).toContain("1 Ocak 2027");
    expect(html).toContain("Mali değeri yoktur");
    expect(html).not.toMatch(/GİB|Gelir İdaresi|VKN|11111111111/);
  });

  it("stays closed to other shops and to visitors without the tracking code", async () => {
    session.user = { ...OWN, tenantId: "shop-2" };
    expect((await get("inv-1")).status).toBe(404);
    session.user = null as any;
    expect((await get("inv-1")).status).toBe(404);
    expect((await get("inv-1", "&t=yanlis")).status).toBe(404);
    const { createRepairTrackingToken } = await import("../lib/repair-tracking");
    expect((await get("inv-1", `&t=${createRepairTrackingToken("rep-1")}`)).status).toBe(200);
  });

  it("escapes customer text", async () => {
    expect(await (await get("inv-1")).text()).not.toContain("<b>Kaya</b>");
  });
});

describe("e-arşiv faturası", () => {
  const post = async (body: unknown) =>
    (await import("../app/api/invoices/e-archive/route")).POST(
      new Request("http://x.test", { method: "POST", body: JSON.stringify(body) }),
    );

  it("rejects a sale that belongs to another shop", async () => {
    demo = false;
    db.transaction = { findFirst: async ({ where }: any) => (where.tenantId === "shop-2" ? { id: "t", customerId: "c2" } : null) };
    db.invoice = { create: vi.fn() };
    const res = await post({ transactionNo: "TX-1", totalAmount: 10 });
    expect(res.status).toBe(404);
    expect(db.invoice.create).not.toHaveBeenCalled();
  });

  it("records the sale's own customer, shop and amount", async () => {
    demo = false;
    db.transaction = { findFirst: async () => ({ id: "t", customerId: "c1", totalAmount: 750 }) };
    db.invoice = { create: vi.fn(async ({ data }: any) => ({ id: "inv-9", ...data })) };
    const res = await post({ transactionNo: "TX-1", totalAmount: 10, customerId: "c2" });
    expect(res.status).toBe(200);
    expect(db.invoice.create.mock.calls[0][0].data).toMatchObject({ customerId: "c1", tenantId: "shop-1", totalAmount: 750 });
  });
});

describe("uyarılar", () => {
  it("works without the database and stays inside the shop", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T09:00:00Z"), toFake: ["Date"] });
    const res = await (await import("../app/api/alerts/route")).GET();
    vi.useRealTimers();
    const body = await res.json();
    expect(body.error).toBeFalsy();
    const data = body.data ?? body;
    expect(data.criticalStock.map((s: any) => s.id)).toEqual(["s1"]);
    expect(data.overdueCredit).toEqual([expect.objectContaining({ customerName: "Bizim müşteri", balance: 300 })]);
  });
});

describe("denetim kayıtları", () => {
  it("reads the chosen days in Istanbul time, with either end left open", async () => {
    demo = false;
    db.auditLog = { findMany: vi.fn(async () => []) };
    const { GET } = await import("../app/api/audit-log/route");
    await GET(new Request("http://x.test/a?from=2026-12-31&to=2026-12-31"));
    await GET(new Request("http://x.test/a?to=2026-12-31"));
    const range = (i: number) => db.auditLog.findMany.mock.calls[i][0].where.createdAt;
    expect(range(0).gte.toISOString()).toBe("2026-12-30T21:00:00.000Z");
    expect(range(0).lt.toISOString()).toBe("2026-12-31T21:00:00.000Z");
    expect(range(1).lt.toISOString()).toBe("2026-12-31T21:00:00.000Z");
  });
});

describe("abonelik bilgisi", () => {
  const get = async () => (await import("../app/api/tenant/subscription/route")).GET();

  it("gives the shop its own licence without the platform's private notes", async () => {
    store.customers[0].notes = JSON.stringify({
      isSaaS: true,
      plan: "Pro",
      licenseEnd: "2027-05-22",
      leadHistory: [{ note: "gizli görüşme notu" }],
      billingLedger: [{ id: "b1", type: "CHARGE", amount: 500, dueDate: "2027-01-10", status: "PENDING", description: "Lisans", internalNote: "gizli" }],
    });
    const res = await get();
    const text = JSON.stringify(await res.json());
    expect(JSON.parse(text)).toMatchObject({ plan: "Pro", licenseEnd: "2027-05-22", billingLedger: [{ id: "b1", amount: 500 }] });
    expect(text).not.toContain("gizli");
  });

  it("answers 404 when the shop record is missing", async () => {
    session.user = { ...OWN, tenantId: "yok" };
    expect((await get()).status).toBe(404);
  });
});

describe("yeni müşteri", () => {
  const create = async (extra: object) => {
    const { POST } = await import("../app/api/customers/route");
    const body = { fullName: "Işıl Karakaya", phone: "05325550118", creditLimit: 2500, ...extra };
    await POST(new Request("http://x/api/customers", { method: "POST", body: JSON.stringify(body) }));
    return store.customers.find((c: any) => c.id === "cust-new");
  };

  it("istekte başka firma yazsa da kaydı açan mağazaya eklenir", async () => {
    expect((await create({ tenantId: "shop-2" })).tenantId).toBe("shop-1");
  });
  it("veresiye limiti kaydedilir", async () => {
    expect((await create({})).creditLimit).toBe(2500);
  });
});

describe("kasa listeleri", () => {
  const as = (role: string, permissions: string[]) => {
    session.user = { ...OWN, role, rolePermissions: { [role]: permissions } } as any;
  };
  const read = async (route: "products" | "banks") => {
    const mod = route === "products" ? await import("../app/api/products/route") : await import("../app/api/banks/route");
    return (await (await (mod.GET as any)(new Request("http://x.test/api"))).json()) as any[];
  };
  beforeEach(() => {
    store.stockItems[0] = { ...store.stockItems[0], purchasePrice: 40, salePrice: 100 };
    store.bankAccounts = [{ id: "k1", tenantId: "shop-1", name: "Kasa", balance: 9000 }];
  });

  it("gives the cashier sale prices without the purchase price", async () => {
    as("CASHIER", ["pos"]);
    const [product] = await read("products");
    expect(product.salePrice).toBe("100.00");
    expect(product).not.toHaveProperty("purchasePrice");
  });
  it("gives the cashier account names without the balance", async () => {
    as("CASHIER", ["pos"]);
    const [bank] = await read("banks");
    expect(bank.name).toBe("Kasa");
    expect(bank).not.toHaveProperty("balance");
  });
  it("hides them on the database path too", async () => {
    demo = false;
    as("CASHIER", ["pos"]);
    db.product = { findMany: async () => [{ id: "p1", salePrice: 100, purchasePrice: 40 }] };
    db.bankAccount = { findMany: async () => [{ id: "k1", name: "Kasa", balance: 9000 }] };
    expect((await read("products"))[0]).toEqual({ id: "p1", salePrice: 100 });
    expect((await read("banks"))[0]).toEqual({ id: "k1", name: "Kasa" });
  });
  it("shows both to staff with stock and finance access, and to managers", async () => {
    as("CASHIER", ["pos", "stock", "invoicing"]);
    expect((await read("products"))[0].purchasePrice).toBe("40.00");
    expect((await read("banks"))[0].balance).toBe(9000);
    as("MANAGER", ["pos"]);
    expect((await read("products"))[0].purchasePrice).toBe("40.00");
    expect((await read("banks"))[0].balance).toBe(9000);
  });
});
