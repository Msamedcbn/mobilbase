import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isMailEnabled, sendMail } from "@/lib/mail";
import { logStudioAction } from "@/lib/studio-audit";
import { renderInvoiceHtml } from "@/lib/studio-invoice";
import { isTenantNotes, readTenantMeta } from "@/lib/studio-tenant";
import { findTenantById } from "@/lib/tenant-store";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const { entryId } = await req.json().catch(() => ({}));
  const firm = await findTenantById(params.id);
  if (!firm || !isTenantNotes(firm.notes)) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });

  const meta = readTenantMeta(firm.notes);
  const entry = meta.billingLedger.find((e) => e.id === entryId);
  if (!entry) return NextResponse.json({ error: "Cari kayıt bulunamadı." }, { status: 404 });
  if (!firm.email) return NextResponse.json({ error: "Firmanın e-posta adresi yok. Özet sekmesinden ekleyin." }, { status: 400 });
  if (!isMailEnabled()) {
    return NextResponse.json({ error: "E-posta servisi ayarlı değil, bu yüzden gönderilmedi." }, { status: 503 });
  }

  const { title, html } = renderInvoiceHtml(entry, { ...firm, ...meta });
  try {
    await sendMail({ to: firm.email, subject: `${title}: ${entry.description || firm.fullName}`, html, category: "studio-invoice" });
  } catch (error) {
    console.error("[studio/invoice-email]", error);
    return NextResponse.json({ error: "E-posta gönderilemedi. Biraz sonra yeniden deneyin." }, { status: 502 });
  }

  await logStudioAction({
    actor: auth.user.fullName || auth.user.email,
    action: "INVOICE_EMAILED",
    targetType: "LEDGER",
    targetId: params.id,
    detail: `${title} e-posta ile gönderildi: ${entry.description}`,
  });
  return NextResponse.json({ success: true, message: `${title} ${firm.email} adresine gönderildi.` });
}
