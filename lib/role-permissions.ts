/**
 * Varsayılan modül yetkileri — login ve /api/auth/me aynı kaynağı kullanır.
 *
 * Tenant kaydındaki `rolePermissions` eksik roller içerebilir (self-servis
 * deneme hesapları yalnızca CASHIER yazıyordu). Kayıt varsayılanın yerine
 * geçerse o rollerin menüsü tamamen boş kalıyor; bu yüzden rol bazında
 * birleştirilir.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  PLATFORM_OWNER: ["pos", "repairs", "stock", "invoicing", "buyback", "branches"],
  ADMIN: ["pos", "repairs", "stock", "invoicing", "buyback", "branches"],
  MANAGER: ["pos", "repairs", "stock", "invoicing", "buyback", "branches"],
  CASHIER: ["pos"],
  TECHNICIAN: ["repairs"],
  ACCOUNTANT: ["invoicing"],
  STUDIO_OPERATOR: [],
};

export function resolveRolePermissions(stored: unknown): Record<string, string[]> {
  const resolved: Record<string, string[]> = { ...DEFAULT_ROLE_PERMISSIONS };
  if (!stored || typeof stored !== "object") return resolved;
  for (const [role, modules] of Object.entries(stored as Record<string, unknown>)) {
    if (Array.isArray(modules)) resolved[role] = modules.filter((m): m is string => typeof m === "string");
  }
  return resolved;
}
