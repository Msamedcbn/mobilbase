import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { readLocalStore, writeLocalStore } from "@/lib/local-store";
import { requireRole } from "@/lib/auth";
import { summarizeLedger } from "@/lib/studio-finance";
import { describeTenantChanges, isTenantNotes, mergeTenantMetadata, readTenantMeta } from "@/lib/studio-tenant";
import { parseTenantMetadata, stringifyTenantMetadata } from "@/lib/tenant-metadata";
import { findTenantById } from "@/lib/tenant-store";
import { logStudioAction } from "@/lib/studio-audit";

const toResponseMeta = (notes: string | null) => ({ ...parseTenantMetadata(notes), ...readTenantMeta(notes) });

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;

  const customerId = params.id;

  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    const customer = store.customers.find((c) => c.id === customerId);
    if (!customer) {
      return NextResponse.json({ error: "Firma bulunamadı" }, { status: 404 });
    }

    const customerDevices = store.devices.filter((d) => d.customerId === customerId);
    const accountEntries = (store.accountEntries || [])
      .filter((e) => e.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const buybacks = store.buybacks
      .filter((b) => b.customerId === customerId)
      .map((b) => {
        const dev = customerDevices.find((d) => d.id === b.deviceId);
        return {
          ...b,
          device: dev ? { brand: dev.brand, model: dev.model } : null,
        };
      });
    const posSales = (store.transactions || [])
      .filter((t) => t.customerId === customerId && t.note?.includes("POS"))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    const deviceIds = customerDevices.map((d) => d.id);
    const repairs = (store.repairs || [])
      .filter((r) => deviceIds.includes(r.deviceId))
      .map((r) => {
        const dev = customerDevices.find((d) => d.id === r.deviceId);
        return {
          ...r,
          device: dev ? { brand: dev.brand, model: dev.model } : null,
        };
      })
      .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());

    const saasMetadata = toResponseMeta(customer.notes);
    const financialSummary = summarizeLedger(saasMetadata.billingLedger);
    return NextResponse.json({
      customer,
      saasMetadata,
      financialSummary,
      devices: customerDevices,
      accountEntries,
      buybacks,
      posSales,
      repairs,
    });
  }

  try {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      return NextResponse.json({ error: "Firma bulunamadı" }, { status: 404 });
    }

    const devices = await prisma.device.findMany({
      where: { customerId },
    });

    const accountEntries = await prisma.accountEntry.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
    });

    const buybacks = await prisma.buybackDeal.findMany({
      where: { customerId },
      include: {
        device: {
          select: { brand: true, model: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const posSales = await prisma.posSale.findMany({
      where: { customerId },
      orderBy: { soldAt: "desc" },
    });

    const deviceIds = devices.map((d) => d.id);
    const repairs = await prisma.repairRecord.findMany({
      where: { deviceId: { in: deviceIds } },
      include: {
        device: {
          select: { brand: true, model: true },
        },
      },
      orderBy: { receivedAt: "desc" },
    });

    const saasMetadata = toResponseMeta(customer.notes);
    const financialSummary = summarizeLedger(saasMetadata.billingLedger);
    return NextResponse.json({
      customer,
      saasMetadata,
      financialSummary,
      devices,
      accountEntries,
      buybacks,
      posSales,
      repairs,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Bir hata oluştu" }, { status: 500 });
  }
}

/**
 * Firma kaydını günceller. Gövdede gönderilmeyen alan olduğu gibi kalır;
 * birleştirme kuralları lib/studio-tenant.ts içinde.
 */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const tenantId = params.id;
  try {
    const body = await req.json();
    const { saasMetadata, actionType } = body;
    if (!saasMetadata || typeof saasMetadata !== "object" || Array.isArray(saasMetadata)) {
      return NextResponse.json({ error: "Kaydedilecek firma bilgisi eksik." }, { status: 400 });
    }
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (actionType === "QUICK_EXTEND" && reason.length < 5) {
      return NextResponse.json({ error: "Lisans uzatmak için en az 5 karakterlik bir gerekçe yazın." }, { status: 400 });
    }

    const tenant = await findTenantById(tenantId);
    if (!tenant || !isTenantNotes(tenant.notes)) {
      return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });
    }

    const before = parseTenantMetadata(tenant.notes);
    const after = {
      ...mergeTenantMetadata(before, saasMetadata),
      isSaaS: true,
      // Lisans satılınca deneme biter; yoksa firma deneme tarihinde kilitlenirdi.
      ...(actionType === "QUICK_EXTEND" && before.isTrial ? { isTrial: false, leadStatus: "WON" } : {}),
    };
    const contact = {
      ...(body.fullName ? { fullName: String(body.fullName).trim() } : {}),
      ...(body.phone ? { phone: String(body.phone).trim() } : {}),
      ...(body.email !== undefined ? { email: String(body.email ?? "").trim() || null } : {}),
    };
    const notes = stringifyTenantMetadata(after);

    let customer;
    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const index = store.customers.findIndex((c) => c.id === tenantId);
      store.customers[index] = { ...store.customers[index], ...contact, notes };
      customer = store.customers[index];
      await writeLocalStore(store);
    } else {
      customer = await prisma.customer.update({ where: { id: tenantId }, data: { ...contact, notes } });
    }

    const actor = auth.user.fullName || auth.user.email;
    const changes = describeTenantChanges(before, after);
    if (actionType === "QUICK_EXTEND") {
      await logStudioAction({ actor, action: "LICENSE_EXTENDED", targetType: "TENANT", targetId: tenantId, detail: reason });
    }
    for (const change of changes) {
      await logStudioAction({ actor, ...change, targetId: tenantId });
    }

    return NextResponse.json({ success: true, notes, customer });
  } catch (error: any) {
    console.error("[studio/customers] PUT", error);
    return NextResponse.json({ error: "Firma kaydedilemedi. Değişiklik yapılmadı." }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const customerId = params.id;
  const body = await req.json().catch(() => ({}));
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5) {
    return NextResponse.json({ error: "Firmayı silmek için en az 5 karakterlik bir gerekçe yazın." }, { status: 400 });
  }

  try {
    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const targetCustomer = store.customers.find((c) => c.id === customerId);

      // 1. Remove users belonging to this tenant
      store.users = (store.users || []).filter((u) => u.tenantId !== customerId);
      
      // 2. Remove branches
      const tenantBranchIds = (store.branches || []).filter((b) => b.tenantId === customerId).map((b) => b.id);
      store.branches = (store.branches || []).filter((b) => b.tenantId !== customerId);
      
      // 3. Remove bank accounts
      store.bankAccounts = (store.bankAccounts || []).filter((b) => b.tenantId !== customerId);
      
      // 4. Remove stock items + linked cost/log data
      const tenantStockIds = (store.stockItems || []).filter((s) => s.tenantId === customerId).map((s) => s.id);
      store.stockItems = (store.stockItems || []).filter((s) => s.tenantId !== customerId);
      store.stockCostEvents = (store.stockCostEvents || []).filter((e) => !tenantStockIds.includes(e.stockItemId));
      store.stockLogs = (store.stockLogs || []).filter((l) => !tenantStockIds.includes(l.entityId));
      
      // 5. Remove transactions and tenant-scoped side modules
      store.transactions = (store.transactions || []).filter((t) => t.tenantId !== customerId);
      store.corporateQuotes = (store.corporateQuotes || []).filter((q) => q.tenantId !== customerId);
      store.repairPriceItems = (store.repairPriceItems || []).filter((p) => p.tenantId !== customerId);
      
      // 6. Remove customer devices, repairs, and buybacks
      const tenantCustIds = store.customers.filter((c) => c.tenantId === customerId).map((c) => c.id);
      
      const removedDeviceIds = store.devices
        .filter((d) => tenantCustIds.includes(d.customerId))
        .map((d) => d.id);
      store.devices = store.devices.filter((d) => !tenantCustIds.includes(d.customerId));
      store.repairs = (store.repairs || []).filter((r) => !removedDeviceIds.includes(r.deviceId));
      store.buybacks = store.buybacks.filter((b) => !tenantCustIds.includes(b.customerId));
      store.accountEntries = (store.accountEntries || []).filter((e) => !tenantCustIds.includes(e.customerId));
      
      // 7. Remove retail customers
      store.customers = store.customers.filter((c) => c.tenantId !== customerId);
      
      // 8. Remove branch relations to avoid orphan records
      store.productBranchStocks = (store.productBranchStocks || []).filter((pbs) => !tenantBranchIds.includes(pbs.branchId));
      store.transferLogs = (store.transferLogs || []).filter(
        (t) => !tenantBranchIds.includes(t.sourceBranchId) && !tenantBranchIds.includes(t.targetBranchId)
      );

      // 9. Remove the company (customer) itself
      const initialLength = store.customers.length;
      store.customers = store.customers.filter((c) => c.id !== customerId);

      if (store.customers.length === initialLength) {
        return NextResponse.json({ error: "Firma bulunamadı" }, { status: 404 });
      }

      await writeLocalStore(store);
      await logStudioAction({
        actor: auth.user.fullName || auth.user.email,
        action: "TENANT_DELETED",
        targetType: "TENANT",
        targetId: customerId,
        detail: reason,
        context: { tenantName: targetCustomer?.fullName ?? null },
      });
      return NextResponse.json({ success: true, message: "Firma ve tüm verileri silindi." });
    }

    // DB Mode: run cascade deletes in transaction
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      return NextResponse.json({ error: "Firma bulunamadı" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Delete AppUsers
      await tx.appUser.deleteMany({ where: { tenantId: customerId } });
      
      // 2. Delete tenant-scoped feature tables
      await tx.corporateQuote.deleteMany({ where: { tenantId: customerId } });
      await tx.repairPriceItem.deleteMany({ where: { tenantId: customerId } });

      // 3. Delete Invoices
      await tx.invoice.deleteMany({ where: { tenantId: customerId } });
      
      // 4. Delete Transactions (this cascades to TransactionItem)
      await tx.transaction.deleteMany({ where: { tenantId: customerId } });
      
      // 5. Delete PosSales
      await tx.posSale.deleteMany({ where: { tenantId: customerId } });
      
      // 6. Delete StockItems
      await tx.stockItem.deleteMany({ where: { tenantId: customerId } });
      
      // 7. Delete Products (this cascades to ProductBranchStock)
      await tx.product.deleteMany({ where: { tenantId: customerId } });
      
      // 8. Delete BankAccounts
      await tx.bankAccount.deleteMany({ where: { tenantId: customerId } });
      
      // 9. Delete Branches
      await tx.branch.deleteMany({ where: { tenantId: customerId } });
      
      // 10. Delete retail Customers (this cascades to Device, RepairRecord, BuybackDeal, AccountEntry, BuybackWizardData, etc.)
      // Exclude the tenant's own Customer record (tenantId === id for the tenant root row) so step 11 still finds it.
      await tx.customer.deleteMany({ where: { tenantId: customerId, id: { not: customerId } } });
      
      // 11. Delete the tenant Customer record itself
      await tx.customer.delete({ where: { id: customerId } });
    });

    await logStudioAction({
      actor: auth.user.fullName || auth.user.email,
      action: "TENANT_DELETED",
      targetType: "TENANT",
      targetId: customerId,
      detail: reason,
      context: { tenantName: customer.fullName },
    });

    return NextResponse.json({ success: true, message: "Firma ve tüm verileri başarıyla silindi." });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Firma silinirken hata oluştu" }, { status: 500 });
  }
}
