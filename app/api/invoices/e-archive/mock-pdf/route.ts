import { NextRequest } from "next/server";
import { getEffectiveTenantId, getSessionUser } from "@/lib/auth";
import { verifyRepairTrackingToken } from "@/lib/repair-tracking";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { prisma } from "@/lib/prisma";

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ENTITIES[c]);

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>
body{margin:0;padding:24px;background:#f8fafc;color:#0f172a;font:15px/1.5 Arial,sans-serif}
main{max-width:640px;margin:0 auto;padding:32px;background:#fff;border:1px solid #e2e8f0;border-radius:12px}
h1{margin:0 0 4px;font-size:20px}p{margin:0 0 20px;color:#475569}
dl{display:grid;grid-template-columns:auto 1fr;gap:10px 24px;margin:0}dt{color:#475569}dd{margin:0;text-align:right;overflow-wrap:anywhere}
.total{font-weight:700;font-size:18px;color:#0f172a}footer{margin-top:28px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;color:#475569}
@media print{body{padding:0;background:#fff}main{border:0;padding:0}}
</style></head><body><main>${body}</main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } },
  );

/**
 * Servis kaydının ücret özeti. Bağlantıyı yalnızca takip kodunu doğrulayan müşteri ya da mağaza görür;
 * numarası tam eşleşmeyen istekte hiçbir kayıt gösterilmez.
 */
export async function GET(req: NextRequest) {
  const query = new URL(req.url).searchParams;
  const id = query.get("uuid");
  const found =
    id && !isDbDisabledMode()
      ? await prisma.invoice.findUnique({ where: { id }, include: { customer: true, tenant: { select: { fullName: true } } } })
      : null;
  const user = getSessionUser();
  const allowed =
    found &&
    ((user && (await getEffectiveTenantId(user)) === found.tenantId) ||
      (found.repairRecordId && verifyRepairTrackingToken(found.repairRecordId, query.get("t"))));
  const invoice = allowed ? found : null;
  if (!invoice) return page("Kayıt bulunamadı", "<h1>Kayıt bulunamadı</h1><p>Bağlantı geçersiz ya da kayıt silinmiş. Mağazadan yeni bağlantı isteyin.</p>", 404);

  const total = Number(invoice.totalAmount).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const date = new Date(invoice.issuedAt).toLocaleDateString("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" });
  const row = (label: string, value: string, cls = "") => `<dt class="${cls}">${label}</dt><dd class="${cls}">${escapeHtml(value)}</dd>`;
  return page(
    `Ücret özeti ${escapeHtml(invoice.invoiceNo)}`,
    `<h1>${escapeHtml(invoice.tenant?.fullName ?? "Ücret özeti")}</h1><p>Ücret özeti</p><dl>
${row("Kayıt no", invoice.invoiceNo)}${row("Tarih", date)}${row("Müşteri", invoice.customer.fullName)}${row("Toplam", `${total} TL`, "total")}
</dl><footer>Bilgilendirme amaçlıdır. Mali değeri yoktur, fatura yerine geçmez.</footer>
<script>if (location.search.includes("print=true")) print();</script>`,
  );
}
