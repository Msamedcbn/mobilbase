import { describe, expect, it } from "vitest";
import { accessOf, apiModuleForPath, canCallApi, canOpen, canSeeFinance, hasModule, moduleForPath, NAV_SECTIONS, type ShopAccess } from "@/lib/shop-nav";

const access = (role: string, perms: string[] = [], modules: Record<string, boolean> = {}): ShopAccess => ({
  role, permissions: { [role]: perms }, modules,
});

describe("moduleForPath", () => {
  it("knows the module of every menu page that has one", () => {
    for (const item of NAV_SECTIONS.flatMap((s) => s.items)) {
      expect([item.href, moduleForPath(item.href)]).toEqual([item.href, item.module ?? null]);
    }
  });
  it("does not mistake a longer name for a menu page", () => {
    expect(moduleForPath("/stokta")).toBeNull();
    expect(moduleForPath("/stok/kart")).toBe("stock");
  });
});

describe("hasModule", () => {
  it("counts a module without a record as open", () => {
    expect(hasModule(access("MANAGER", ["pos"]), "pos")).toBe(true);
  });
  it("closes a module for everyone when the firm does not have it", () => {
    expect(hasModule(access("MANAGER", ["buyback"], { buyback: false }), "buyback")).toBe(false);
  });
  it("keeps finance away from a technician", () => {
    expect(hasModule(access("TECHNICIAN", ["repairs"]), "invoicing")).toBe(false);
  });
});

describe("canOpen", () => {
  it("lets pages without a module through for every signed-in user", () => {
    expect(canOpen(access("CASHIER", ["pos"]), "/uyarilar")).toBe(true);
  });
  it("hides the subscription page from staff who cannot manage settings", () => {
    expect(canOpen(access("CASHIER", ["pos"]), "/ayarlar/abonelik")).toBe(false);
    expect(canOpen(access("MANAGER", ["branches"]), "/ayarlar/abonelik")).toBe(true);
  });
  it("hides everything until the session is known", () => {
    expect(canOpen(null, "/pos")).toBe(false);
  });
});

describe("accessOf", () => {
  it("fills in default permissions when the session carries none", () => {
    expect(hasModule(accessOf({ role: "TECHNICIAN" }), "repairs")).toBe(true);
  });
});

describe("canSeeFinance", () => {
  it("shows turnover to managers even if invoicing is not in their package", () => {
    expect(canSeeFinance(access("MANAGER", ["pos"], { invoicing: false }))).toBe(true);
  });
  it("shows it to staff only when the manager granted finance access", () => {
    expect(canSeeFinance(access("CASHIER", ["pos"]))).toBe(false);
    expect(canSeeFinance(access("ACCOUNTANT", ["invoicing"]))).toBe(true);
  });
});

describe("apiModuleForPath", () => {
  it("guards the endpoints of every module", () => {
    const cases = { "/api/pos/checkout": "pos", "/api/buybacks/1": "buyback", "/api/repairs": "repairs", "/api/stock-items": "stock", "/api/banks": "invoicing", "/api/branches": "branches" };
    for (const [path, module] of Object.entries(cases)) expect([path, apiModuleForPath(path)]).toEqual([path, module]);
  });
  it("leaves shared endpoints open", () => {
    expect(apiModuleForPath("/api/customers")).toBeNull();
  });
});

describe("canCallApi", () => {
  const cashier = access("CASHIER", ["pos"]);
  const technician = access("TECHNICIAN", ["repairs"]);
  const accountant = access("ACCOUNTANT", ["invoicing"]);

  it("lets the cashier read everything the register needs", () => {
    for (const path of ["/api/products", "/api/branches", "/api/banks", "/api/installments/settings"]) {
      expect([path, canCallApi(cashier, "GET", path)]).toEqual([path, true]);
    }
    expect(canCallApi(cashier, "POST", "/api/invoices/e-archive")).toBe(true);
  });
  it("still keeps the cashier from changing stock, accounts and branches", () => {
    for (const path of ["/api/products", "/api/branches", "/api/banks", "/api/installments/settings"]) {
      expect([path, canCallApi(cashier, "POST", path)]).toEqual([path, false]);
    }
    expect(canCallApi(cashier, "GET", "/api/banks/b1/transactions")).toBe(false);
    expect(canCallApi(cashier, "GET", "/api/expenses")).toBe(false);
  });
  it("lets the technician pick an account on delivery, not read stock", () => {
    expect(canCallApi(technician, "GET", "/api/banks")).toBe(true);
    expect(canCallApi(technician, "GET", "/api/products")).toBe(false);
  });
  it("lets finance staff fill in quotes and expenses", () => {
    expect(canCallApi(accountant, "GET", "/api/products")).toBe(true);
    expect(canCallApi(accountant, "GET", "/api/branches")).toBe(true);
  });
  it("does not open a module the firm does not have", () => {
    expect(canCallApi(access("CASHIER", ["pos"], { pos: false }), "GET", "/api/products")).toBe(false);
  });
  it("leaves addresses without a module alone", () => {
    expect(canCallApi(cashier, "GET", "/api/customers")).toBe(true);
  });
});
