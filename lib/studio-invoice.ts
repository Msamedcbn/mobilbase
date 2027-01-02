import type { BillingLedgerEntry } from "@/lib/studio-finance";
import { formatDate, formatMoney } from "@/lib/studio-format";

export const LEDGER_CATEGORY_LABEL: Record<string, string> = {
  LICENSE: "Lisans",
  SUPPORT: "Destek",
  CUSTOM_DEV: "Özel geliştirme",
  SMS_PACK: "SMS paketi",
};

type InvoiceFirm = {
  fullName: string;
  phone: string;
  email: string | null;
  authorizedPerson?: string;
  taxOffice?: string;
  taxNumber?: string;
  city?: string;
};

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Firmaya giden ödeme bildirimi veya tahsilat makbuzu. Resmî fatura değildir;
 * KDV satırı bilerek yok, yalnızca kayıttaki tutar yazılır.
 */
export function renderInvoiceHtml(entry: BillingLedgerEntry, firm: InvoiceFirm): { title: string; html: string } {
  const title = entry.type === "CHARGE" ? "Ödeme bildirimi" : "Tahsilat makbuzu";
  const row = (label: string, value?: string) =>
    value ? `<tr><td style="padding:6px 0;color:#4a5b70;width:150px">${label}</td><td style="padding:6px 0">${escapeHtml(value)}</td></tr>` : "";
  const html = `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>${title} ${escapeHtml(entry.referenceNo)}</title></head>
<body style="margin:0;padding:32px;font-family:'Segoe UI',Arial,sans-serif;font-size:15px;color:#0d1b2e;background:#fff">
<div style="max-width:640px;margin:0 auto">
  <p style="margin:0;color:#4a5b70">VibeGSM</p>
  <h1 style="margin:4px 0 24px;font-size:26px;font-weight:600">${title}</h1>
  <table style="width:100%;border-collapse:collapse">
    ${row("Firma", firm.fullName)}
    ${row("Yetkili", firm.authorizedPerson)}
    ${row("Vergi dairesi / no", [firm.taxOffice, firm.taxNumber].filter(Boolean).join(" / "))}
    ${row("Şehir", firm.city)}
    ${row("Telefon", firm.phone)}
    ${row("E-posta", firm.email ?? "")}
  </table>
  <hr style="border:0;border-top:1px solid #d6dee7;margin:20px 0">
  <table style="width:100%;border-collapse:collapse">
    ${row("Açıklama", entry.description)}
    ${row("Tür", LEDGER_CATEGORY_LABEL[entry.category] ?? entry.category)}
    ${row("Tarih", formatDate(entry.date))}
    ${entry.type === "CHARGE" ? row("Son ödeme", formatDate(entry.dueDate)) : ""}
    ${row("Kayıt no", entry.referenceNo)}
  </table>
  <p style="margin:24px 0 0;font-size:22px;font-weight:600">Tutar: ${formatMoney(entry.amount)}</p>
  <p style="margin:28px 0 0;color:#4a5b70;font-size:13px">Bu belge bilgilendirme amaçlıdır, resmî fatura yerine geçmez.</p>
</div></body></html>`;
  return { title, html };
}
