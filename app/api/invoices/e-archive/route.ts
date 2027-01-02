import { prisma } from "@/lib/prisma";
import { requireRole, getEffectiveTenantId } from "@/lib/auth";
import { getErrorCode, getErrorMessage, getErrorStatus } from "@/lib/errors";
import { fail, ok } from "@/lib/api-response";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import crypto from "node:crypto";
import { isEArchiveEnabled, requireFeature } from "@/lib/feature-flags";

export async function POST(req: Request) {
  const auth = requireRole(["ADMIN", "CASHIER"]);
  if (auth.error) return auth.error;

  const disabled = requireFeature(isEArchiveEnabled(), "e-Arşiv fatura entegrasyonu henüz aktif değil.");
  if (disabled) return disabled;

  try {
    const { transactionNo } = await req.json();
    if (!transactionNo) return fail("İşlem numarası zorunludur", "VALIDATION", 400);

    const invoiceUuid = crypto.randomUUID();
    const invoiceNo = `GIB${new Date().getFullYear()}${Math.floor(100000000 + Math.random() * 900000000)}`;
    const signedAt = new Date().toISOString();

    const sample = {
      success: true,
      invoiceUuid,
      invoiceNo,
      signedAt,
      xmlUrl: null,
      gibStatus: "GONDERILMEDI",
      message: "Deneme kaydı oluşturuldu; Gelir İdaresi'ne gönderilmedi.",
    };
    if (isDbDisabledMode()) {
      return ok({ ...sample, pdfUrl: `/api/invoices/e-archive/mock-pdf?uuid=${invoiceUuid}` });
    }

    // Müşteri ve tutar ekrandan değil, mağazanın kendi satış kaydından alınır.
    const tenantId = await getEffectiveTenantId(auth.user);
    const sale = await prisma.transaction.findFirst({ where: { transactionNo, tenantId } });
    if (!sale) return fail("Satış kaydı bulunamadı", "NOT_FOUND", 404);
    if (!sale.customerId) return fail("Fatura için satışta müşteri seçilmiş olmalı", "VALIDATION", 400);

    const invoice = await prisma.invoice.create({
      data: {
        customerId: sale.customerId,
        tenantId,
        invoiceNo,
        totalAmount: sale.totalAmount,
        paidAmount: sale.totalAmount,
        dueAmount: 0,
        issuedAt: signedAt,
      },
    });
    return ok({ ...sample, invoiceId: invoice.id, pdfUrl: `/api/invoices/e-archive/mock-pdf?uuid=${invoice.id}` });
  } catch (error) {
    return fail(getErrorMessage(error), getErrorCode(error), getErrorStatus(error));
  }
}
