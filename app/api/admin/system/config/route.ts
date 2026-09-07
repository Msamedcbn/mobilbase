import { requireRole } from "@/lib/auth";
import { ok } from "@/lib/api-response";
import { getBootstrapStatus } from "@/lib/config";
import { isMailEnabled, getMailFrom } from "@/lib/mail";
import { isBuybackBackofficeAdminOnly, isBuybackBackofficeEnabled, isBuybackOpsEnabled, isErpSyncEnabled, isReconciliationEnabled } from "@/lib/feature-flags";

export async function GET() {
  const auth = requireRole(["ADMIN", "MANAGER"]);
  if (auth.error) return auth.error;

  return ok({
    tenant: {
      name: process.env.TENANT_NAME ?? "VibeGSM",
      appBaseUrl: process.env.APP_BASE_URL ?? null,
    },
    bootstrap: getBootstrapStatus(),
    featureFlags: {
      buybackNewOps: isBuybackOpsEnabled(),
      buybackReconciliation: isReconciliationEnabled(),
      buybackErpSync: isErpSyncEnabled(),
      buybackBackoffice: isBuybackBackofficeEnabled(),
      buybackBackofficeAdminOnly: isBuybackBackofficeAdminOnly(),
    },
    mail: {
      provider: "mailtrap",
      enabled: isMailEnabled(),
      from: getMailFrom().address,
    },
  });
}
