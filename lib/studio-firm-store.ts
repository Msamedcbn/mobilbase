import { isTenantNotes } from "@/lib/studio-tenant";
import { findTenantById, updateTenantMetadata } from "@/lib/tenant-store";
import type { TenantMetadata } from "@/lib/tenant-metadata";

/**
 * Yalnızca gerçek bir firma kaydını günceller. Aynı tabloda mağazaların
 * perakende müşterileri de var; onların notu Studio'dan değiştirilemez.
 */
export async function updateFirm(tenantId: string, mutate: (meta: TenantMetadata) => TenantMetadata) {
  const firm = await findTenantById(tenantId);
  if (!firm || !isTenantNotes(firm.notes)) return null;
  const metadata = await updateTenantMetadata(tenantId, mutate);
  return metadata ? { firm, metadata } : null;
}
