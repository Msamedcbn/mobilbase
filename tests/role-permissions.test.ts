import { describe, expect, it } from "vitest";
import { resolveRolePermissions } from "../lib/role-permissions";

describe("resolveRolePermissions", () => {
  it("yalnızca CASHIER kayıtlı deneme hesabında ADMIN menüsünü boşaltmaz", () => {
    const resolved = resolveRolePermissions({ CASHIER: ["pos", "stock"] });
    expect(resolved.ADMIN).toContain("pos");
    expect(resolved.CASHIER).toEqual(["pos", "stock"]);
  });

  it("açıkça kısıtlanmış role dokunmaz", () => {
    expect(resolveRolePermissions({ ADMIN: [] }).ADMIN).toEqual([]);
  });

  it("geçersiz kayıtta varsayılana döner", () => {
    expect(resolveRolePermissions(null).CASHIER).toEqual(["pos"]);
  });
});
