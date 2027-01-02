import { dueDateIso, installmentDueDates } from "@/lib/installment-dates";
import { addMonths, todayIso } from "@/lib/studio-date";
import { prisma } from "@/lib/prisma";
import { posCheckoutSchema } from "@/lib/validations";
import { requireRole } from "@/lib/auth";
import { getErrorCode, getErrorMessage, getErrorStatus } from "@/lib/errors";
import { writeAuditLog } from "@/lib/audit";
import { fail, ok } from "@/lib/api-response";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { readLocalStore, writeLocalStore, localId } from "@/lib/local-store";
import { validateBuybackSellability } from "@/lib/buyback-stock";
import { findPriceMismatch, resolveBranchPrice } from "@/lib/pos-pricing";
import { saveInstallmentSale } from "@/lib/installment-sales";

/**
 * Satış transaction'ı içinde fırlatılır. `return { error }` ile çıkmak
 * Prisma'da commit demektir; stok düşülmüş ama satış reddedilmiş kalırdı.
 */
class CheckoutError extends Error {
  constructor(message: string, readonly code: "VALIDATION" | "NOT_FOUND" | "STOCK", readonly status: number) {
    super(message);
  }
}

// Prisma varsayılanı 5 sn; kalemi çok sepetlerde uzak veritabanına yetmiyordu.
const CHECKOUT_TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

function generateNumericReceiptNo() {
  return `${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
}

/**
 * Authoritative sale price per product, honouring a branch override when one is
 * set. See lib/pos-pricing.ts for why the client-sent price is never trusted.
 */
async function resolveAuthoritativePrices(
  productIds: string[],
  tenantId: string | null | undefined,
  branchId: string | undefined,
): Promise<Map<string, number>> {
  const prices = new Map<string, number>();

  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    for (const id of productIds) {
      const item = (store.stockItems || []).find((s) => s.id === id && s.tenantId === tenantId);
      if (!item) continue;
      const override = branchId
        ? (store.productBranchStocks || []).find((s) => s.productId === id && s.branchId === branchId)?.price
        : null;
      prices.set(id, resolveBranchPrice(item.salePrice, override));
    }
    return prices;
  }

  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, tenantId },
    select: {
      id: true,
      salePrice: true,
      branchStocks: branchId ? { where: { branchId }, select: { price: true } } : false,
    },
  });

  for (const product of products) {
    const override = (product as { branchStocks?: Array<{ price: unknown }> }).branchStocks?.[0]?.price;
    prices.set(product.id, resolveBranchPrice(product.salePrice as unknown as number, override as number | null));
  }
  return prices;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Nakit",
  CREDIT_CARD: "Kart",
  ON_ACCOUNT: "Veresiye",
  INSTALLMENT: "Taksitli",
};

type PaymentLeg = {
  method: "CASH" | "CREDIT_CARD" | "ON_ACCOUNT" | "INSTALLMENT";
  amount: number;
  bankAccountId?: string;
  installmentCount?: number;
  interestRate?: number;
};

// Amount actually owed for this leg once its own interest (if any) is applied.
// `leg.amount` is always the pre-interest portion of the sale allocated to it.
function legFinalAmount(leg: PaymentLeg) {
  if (leg.method === "INSTALLMENT" && leg.interestRate) {
    return Math.round(leg.amount * (1 + leg.interestRate / 100) * 100) / 100;
  }
  return Math.round(leg.amount * 100) / 100;
}

function creditLimitMessage(limit: number, balance: number) {
  const tl = (n: number) => `${n.toLocaleString("tr-TR")} TL`;
  return limit <= 0
    ? "Bu müşterinin veresiye limiti tanımlı değil (0 TL). Müşteriler ekranından limit girin veya nakit/kart seçin."
    : `Müşterinin veresiye/taksit limiti aşılıyor (limit: ${tl(limit)}, mevcut borç: ${tl(balance)}).`;
}

function buildInstallmentSchedule(totalAmount: number, count: number) {
  const dueDates = installmentDueDates(addMonths(todayIso(), 1), count);
  const installments = [];
  const monthlyAmount = Math.round((totalAmount / count) * 100) / 100;
  let addedAmount = 0;

  for (let i = 1; i <= count; i++) {
    let currentInstAmount = monthlyAmount;
    if (i === count) {
      currentInstAmount = Math.round((totalAmount - addedAmount) * 100) / 100;
    } else {
      addedAmount += monthlyAmount;
    }

    installments.push({
      id: localId("inst"),
      installmentNo: i,
      dueDate: dueDateIso(dueDates[i - 1]),
      amount: currentInstAmount,
      status: "UNPAID" as const,
      paidAt: null,
      bankAccountId: null,
    });
  }
  return installments;
}

export async function POST(req: Request) {
  const auth = requireRole(["ADMIN", "CASHIER", "MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = posCheckoutSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue?.path.includes("unitPrice")) {
        return fail("Sepette satış fiyatı girilmemiş ürün var. Stok ekranından fiyatını girin.", "VALIDATION", 400);
      }
      return fail(`Satış bilgileri eksik veya hatalı${issue ? `: ${issue.message}` : ""}`, "VALIDATION", 400);
    }

    const { items, customerId, branchId, relatedBuybackId, tradeInRef } = parsed.data;

    // Fiyat, istemciden gelen değere göre değil sunucudaki kayda göre belirlenir.
    // Aksi halde değiştirilmiş bir istek ürünü istediği tutara satabilirdi.
    const authoritativePrices = await resolveAuthoritativePrices(
      items.map((i) => i.productId),
      auth.user?.tenantId,
      branchId,
    );
    const priceMismatch = findPriceMismatch(items, authoritativePrices);
    if (priceMismatch) {
      if (priceMismatch.kind === "unknown-product") {
        return fail("Sepetteki bir ürün bulunamadı veya bu işletmeye ait değil.", "VALIDATION", 400);
      }
      return fail(
        `Ürün fiyatı güncellenmiş görünüyor (beklenen: ${priceMismatch.expected.toLocaleString("tr-TR")} TL). Sepeti yenileyip tekrar deneyin.`,
        "VALIDATION",
        409,
      );
    }

    const subtotal = items.reduce((sum, item) => {
      const lineBase = item.unitPrice * item.quantity;
      const discount = lineBase * (item.discountPct / 100);
      return sum + (lineBase - discount);
    }, 0);

    const legs: PaymentLeg[] =
      parsed.data.payments && parsed.data.payments.length > 0
        ? parsed.data.payments
        : [
            {
              method: parsed.data.paymentMethod!,
              amount: subtotal,
              bankAccountId: parsed.data.bankAccountId,
              installmentCount: parsed.data.installmentCount,
              interestRate: parsed.data.interestRate,
            },
          ];

    const allocatedSum = Math.round(legs.reduce((s, l) => s + l.amount, 0) * 100) / 100;
    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    if (Math.abs(allocatedSum - roundedSubtotal) > 0.01) {
      return fail(
        `Ödeme tutarları toplamı (${allocatedSum.toLocaleString("tr-TR")} TL) satış tutarına (${roundedSubtotal.toLocaleString("tr-TR")} TL) eşit değil`,
        "VALIDATION",
        400,
      );
    }

    const isSplit = legs.length > 1;
    const totalFinalAmount = legs.reduce((s, l) => s + legFinalAmount(l), 0);
    const debtPortion = legs
      .filter((l) => l.method === "ON_ACCOUNT" || l.method === "INSTALLMENT")
      .reduce((s, l) => s + legFinalAmount(l), 0);

    const soldByUserId = auth.user?.userId ?? null;
    const primaryMethod = isSplit ? "MIXED" : legs[0].method;

    // Per-staff veresiye approval ceiling — ADMIN/MANAGER/PLATFORM_OWNER bypass
    // by design (requireRole already restricted who reaches this point to
    // ADMIN/CASHIER/MANAGER, so the only role this can actually gate is CASHIER).
    if (debtPortion > 0 && auth.user?.role === "CASHIER" && soldByUserId) {
      const actingStaff = isDbDisabledMode()
        ? (await readLocalStore()).users?.find((u) => u.id === soldByUserId)
        : await prisma.appUser.findUnique({ where: { id: soldByUserId }, select: { maxCreditApprovalLimit: true } });
      const staffLimit = actingStaff ? Number((actingStaff as any).maxCreditApprovalLimit) : NaN;
      if (!Number.isNaN(staffLimit) && staffLimit > 0 && debtPortion > staffLimit) {
        return fail(
          `Bu tutar (${debtPortion.toLocaleString("tr-TR")} TL) veresiye onay limitinizi (${staffLimit.toLocaleString("tr-TR")} TL) aşıyor. Bir yöneticiden onay isteyin.`,
          "VALIDATION",
          403,
        );
      }
    }

    let installmentsToReturn: any[] | undefined = undefined;

    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const groupTransactionNo = generateNumericReceiptNo();
      const localStockById = new Map((store.stockItems || []).map((s: any) => [s.id, s]));

      // Check and update branch stock if branchId is provided, else update global stock
      const activeBranchId = branchId;
      if (activeBranchId) {
        if (!store.productBranchStocks) store.productBranchStocks = [];
        for (const item of items) {
          const bStockIndex = store.productBranchStocks.findIndex(
            (s) => s.productId === item.productId && s.branchId === activeBranchId
          );
          const currentStock = bStockIndex !== -1 ? store.productBranchStocks[bStockIndex].stock : 0;
          if (currentStock < item.quantity) {
            return fail(`Seçilen şubede bu ürün için yeterli stok bulunmuyor. (Mevcut: ${currentStock})`, "STOCK", 409);
          }
          const stockItem = localStockById.get(item.productId) as any;
          const sellabilityError = validateBuybackSellability(stockItem);
          if (sellabilityError) return fail(sellabilityError, "VALIDATION", 400);
          if (stockItem && Number(stockItem.quantity) < item.quantity) {
            return fail(`Bu ürün için stok kartı miktarı yetersiz (Mevcut: ${stockItem.quantity})`, "STOCK", 409);
          }
        }
        // Decrement
        for (const item of items) {
          const bStockIndex = store.productBranchStocks.findIndex(
            (s) => s.productId === item.productId && s.branchId === activeBranchId
          );
          if (bStockIndex !== -1) {
            store.productBranchStocks[bStockIndex].stock -= item.quantity;
          }
          const sItemIndex = store.stockItems.findIndex((s) => s.id === item.productId);
          if (sItemIndex !== -1) {
            const stockItem = store.stockItems[sItemIndex] as any;
            const remaining = Number(stockItem.quantity) - item.quantity;
            if (stockItem.imei && remaining <= 0) {
              store.stockItems.splice(sItemIndex, 1);
              store.productBranchStocks = store.productBranchStocks.filter((s) => s.productId !== item.productId);
            } else {
              stockItem.quantity = remaining;
            }
          }
        }
      } else {
        if (!store.stockItems) store.stockItems = [];
        for (const item of items) {
          const sItemIndex = store.stockItems.findIndex((s) => s.id === item.productId);
          const currentStock = sItemIndex !== -1 ? store.stockItems[sItemIndex].quantity : 0;
          if (currentStock < item.quantity) {
            return fail(`Bu ürün için genel stok yetersiz (Mevcut: ${currentStock})`, "STOCK", 409);
          }
          const stockItem = sItemIndex !== -1 ? (store.stockItems[sItemIndex] as any) : null;
          const sellabilityError = validateBuybackSellability(stockItem);
          if (sellabilityError) return fail(sellabilityError, "VALIDATION", 400);
        }
        // Decrement
        for (const item of items) {
          const sItemIndex = store.stockItems.findIndex((s) => s.id === item.productId);
          if (sItemIndex !== -1) {
            const stockItem = store.stockItems[sItemIndex] as any;
            const remaining = Number(stockItem.quantity) - item.quantity;
            if (stockItem.imei && remaining <= 0) {
              store.stockItems.splice(sItemIndex, 1);
            } else {
              stockItem.quantity = remaining;
            }
          }
        }
      }

      if (debtPortion > 0 && customerId) {
        const customer = store.customers.find((c) => c.id === customerId);
        if (!customer) {
          return fail("Müşteri bulunamadi", "NOT_FOUND", 404);
        }
        const customerEntries = (store.accountEntries || []).filter((e) => e.customerId === customerId);
        const netBalance = customerEntries.reduce((sum, entry) => {
          return sum + (entry.type === "DEBIT" ? entry.amount : -entry.amount);
        }, 0);
        const activeInstallmentDebts = (store.installmentSales || [])
          .filter((s) => s.customerId === customerId)
          .reduce((sum, s) => sum + s.remainingAmount, 0);
        const limit = customer.creditLimit ?? 0;
        if (netBalance + activeInstallmentDebts + debtPortion > limit) {
          return fail(creditLimitMessage(limit, netBalance + activeInstallmentDebts), "VALIDATION", 400);
        }
      }

      if (!store.transactions) store.transactions = [];

      legs.forEach((leg, idx) => {
        const legAmount = legFinalAmount(leg);
        const transactionNo = idx === 0 ? groupTransactionNo : generateNumericReceiptNo();
        const legNote =
          idx === 0
            ? `Hizli satış checkout${isSplit ? " (Parçalı Ödeme)" : ""}${relatedBuybackId ? ` / relatedBuybackId:${relatedBuybackId}` : ""}${tradeInRef ? ` / tradeInRef:${tradeInRef}` : ""}${leg.method === "INSTALLMENT" ? ` / Taksitli Satış: ${leg.installmentCount || 1} Taksit / Oran: %${leg.interestRate || 0}` : ""}`
            : `Satış #${groupTransactionNo} — Parça Ödeme (${PAYMENT_METHOD_LABELS[leg.method]})${leg.method === "INSTALLMENT" ? ` / ${leg.installmentCount || 1} Taksit / Oran: %${leg.interestRate || 0}` : ""}`;

        if (leg.method === "ON_ACCOUNT") {
          if (!store.accountEntries) store.accountEntries = [];
          store.accountEntries.push({
            id: localId("entry"),
            customerId: customerId!,
            type: "DEBIT",
            amount: legAmount,
            description: `${transactionNo} no'lu POS satış borcu`,
            createdAt: new Date().toISOString(),
          });
        } else if (leg.method === "INSTALLMENT") {
          const count = leg.installmentCount || 1;
          const installments = buildInstallmentSchedule(legAmount, count);
          if (!store.installmentSales) store.installmentSales = [];
          store.installmentSales.push({
            id: localId("inst-sale"),
            transactionNo,
            tenantId: auth.user.tenantId ?? null,
            customerId: customerId || null,
            totalAmount: legAmount,
            installmentCount: count,
            interestRate: leg.interestRate || 0,
            remainingAmount: legAmount,
            createdAt: new Date().toISOString(),
            installments,
          });
          installmentsToReturn = installments;
        } else if (leg.bankAccountId) {
          const bank = store.bankAccounts?.find((b) => b.id === leg.bankAccountId);
          if (bank) {
            bank.balance = Number(bank.balance) + legAmount;
          }
        }

        store.transactions!.unshift({
          id: localId("tr"),
          transactionNo,
          tenantId: auth.user.tenantId ?? null,
          type: "INCOME" as const,
          paymentMethod: leg.method,
          customerId: customerId || null,
          totalAmount: legAmount,
          note: legNote,
          createdAt: new Date().toISOString(),
          branchId: activeBranchId,
          bankAccountId: leg.bankAccountId || null,
          groupNo: isSplit ? groupTransactionNo : null,
          soldByUserId,
        });
      });

      await writeLocalStore(store);
      return ok({
        transactionId: groupTransactionNo,
        transactionNo: groupTransactionNo,
        groupNo: isSplit ? groupTransactionNo : null,
        paymentMethod: primaryMethod,
        totalAmount: totalFinalAmount,
        relatedBuybackId: relatedBuybackId ?? null,
        tradeInRef: tradeInRef ?? null,
        items: items.map((i) => ({
          productName: store.stockItems.find((item) => item.id === i.productId)?.name ?? i.productId,
          quantity: i.quantity,
          lineTotal: i.unitPrice * i.quantity - (i.unitPrice * i.quantity * i.discountPct) / 100,
        })),
        payments: legs.map((l) => ({
          method: l.method,
          amount: legFinalAmount(l),
          bankAccountId: l.bankAccountId ?? null,
          installmentCount: l.installmentCount ?? null,
          interestRate: l.interestRate ?? null,
        })),
        installments: installmentsToReturn,
      }, 201, "Satış tamamlandı");
    }

    const tenantId = auth.user.tenantId;
    if (!tenantId) return fail("Satış için bir mağaza hesabıyla giriş yapın.", "FORBIDDEN", 403);

    const customer = await prisma.customer.findFirst({
      where: { id: customerId, tenantId },
      include: { accountEntries: true },
    });
    if (!customer) {
      return fail("Müşteri bulunamadi", "NOT_FOUND", 404);
    }
    if (debtPortion > 0) {
      const netBalance = customer.accountEntries.reduce((sum, entry) => {
        return sum + (entry.type === "DEBIT" ? Number(entry.amount) : -Number(entry.amount));
      }, 0);
      const limit = Number(customer.creditLimit);
      if (netBalance + debtPortion > limit) {
        return fail(creditLimitMessage(limit, netBalance), "VALIDATION", 400);
      }
    }

    if (auth.user?.role !== "ADMIN" && auth.user?.role !== "MANAGER" && items.some((i) => i.discountPct > 0)) {
      return fail("Indirim/fiyat override yetkisi sadece admin kullanicida", "FORBIDDEN", 403);
    }

    const bankIds = [...new Set(legs.flatMap((l) => (l.bankAccountId ? [l.bankAccountId] : [])))];
    if (bankIds.length > 0) {
      const ownedBanks = await prisma.bankAccount.count({ where: { id: { in: bankIds }, tenantId } });
      if (ownedBanks !== bankIds.length) return fail("Seçilen kasa/banka hesabı bulunamadı.", "NOT_FOUND", 404);
    }

    const result = await prisma.$transaction(async (tx) => {
      const activeBranchId = branchId;
      const productIds = items.map((i) => i.productId);

      const products = await tx.product.findMany({
        where: { id: { in: productIds }, tenantId },
        include: { branchStocks: true },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));
      const stockItems = await tx.stockItem.findMany({
        where: { tenantId, sku: { in: products.map((p) => p.barcode) } },
        select: { id: true, sku: true, quantity: true, imei: true, isBuybackItem: true, buybackSaleEnabled: true, buybackProcessStatus: true, name: true },
      });
      const stockItemBySku = new Map(stockItems.map((s) => [s.sku, s]));

      for (const item of items) {
        const product = productMap.get(item.productId);
        if (!product) throw new CheckoutError("Sepetteki ürün bulunamadı.", "NOT_FOUND", 404);

        const stockItem = stockItemBySku.get(product.barcode);
        const sellabilityError = validateBuybackSellability(stockItem);
        if (sellabilityError) throw new CheckoutError(sellabilityError, "VALIDATION", 400);
        if (stockItem && stockItem.quantity < item.quantity) {
          throw new CheckoutError(`${product.name} için stok kartı miktarı yetersiz (Stok: ${stockItem.quantity})`, "STOCK", 409);
        }

        // Product.stock toplamdır, şube stokları onun dağılımıdır. İki satış
        // yolu da ikisini birlikte düşer; yoksa genelden satılan tek cihaz
        // şubede satılabilir görünmeye devam ederdi.
        if (activeBranchId) {
          const sold = await tx.productBranchStock.updateMany({
            where: { productId: product.id, branchId: activeBranchId, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (sold.count === 0) {
            const available = product.branchStocks.find((b) => b.branchId === activeBranchId)?.stock ?? 0;
            throw new CheckoutError(`${product.name} için şube stoğu yetersiz (Stok: ${available})`, "STOCK", 409);
          }
          await tx.product.updateMany({
            where: { id: product.id, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
        } else {
          const sold = await tx.product.updateMany({
            where: { id: product.id, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (sold.count === 0) {
            throw new CheckoutError(`${product.name} için stok yetersiz (Stok: ${product.stock})`, "STOCK", 409);
          }
          let excess =
            product.branchStocks.reduce((sum, b) => sum + b.stock, 0) - (product.stock - item.quantity);
          for (const branchStock of product.branchStocks) {
            if (excess <= 0) break;
            const take = Math.min(excess, branchStock.stock);
            if (take <= 0) continue;
            await tx.productBranchStock.update({ where: { id: branchStock.id }, data: { stock: { decrement: take } } });
            excess -= take;
          }
        }

        if (stockItem) {
          // Serialized (IMEI) stock cards represent a single unique unit — once sold
          // there is nothing left to restock, so remove the card instead of leaving
          // a zeroed-out row behind.
          if (stockItem.imei && stockItem.quantity - item.quantity <= 0) {
            await tx.stockItem.delete({ where: { id: stockItem.id } });
          } else {
            await tx.stockItem.update({ where: { id: stockItem.id }, data: { quantity: { decrement: item.quantity } } });
          }
        }
      }

      const groupTransactionNo = generateNumericReceiptNo();
      const createdLegs: Array<{ transaction: any; leg: PaymentLeg }> = [];

      for (let idx = 0; idx < legs.length; idx++) {
        const leg = legs[idx];
        const legAmount = legFinalAmount(leg);
        const dbPaymentMethod = leg.method === "INSTALLMENT" ? "ON_ACCOUNT" : leg.method;
        const transactionNo = idx === 0 ? groupTransactionNo : generateNumericReceiptNo();
        const legNote =
          idx === 0
            ? `Hizli satış checkout${isSplit ? " (Parçalı Ödeme)" : ""}${relatedBuybackId ? ` / relatedBuybackId:${relatedBuybackId}` : ""}${tradeInRef ? ` / tradeInRef:${tradeInRef}` : ""}${leg.method === "INSTALLMENT" ? ` / Taksitli Satış: ${leg.installmentCount || 1} Taksit / Oran: %${leg.interestRate || 0}` : ""}`
            : `Satış #${groupTransactionNo} — Parça Ödeme (${PAYMENT_METHOD_LABELS[leg.method]})${leg.method === "INSTALLMENT" ? ` / ${leg.installmentCount || 1} Taksit / Oran: %${leg.interestRate || 0}` : ""}`;

        const transaction = await tx.transaction.create({
          data: {
            transactionNo,
            type: "INCOME",
            paymentMethod: dbPaymentMethod as any,
            customerId,
            branchId: activeBranchId ?? null,
            totalAmount: legAmount,
            bankAccountId: leg.bankAccountId ?? null,
            tenantId,
            groupNo: isSplit ? groupTransactionNo : null,
            soldByUserId,
            note: legNote,
            items:
              idx === 0
                ? {
                    create: items.map((item) => {
                      const lineBase = item.unitPrice * item.quantity;
                      const discount = lineBase * (item.discountPct / 100);
                      const product = productMap.get(item.productId);
                      return {
                        productId: item.productId,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        lineTotal: lineBase - discount,
                        unitCost: product ? Number(product.purchasePrice) : 0,
                      };
                    }),
                  }
                : undefined,
          },
          include: { items: { include: { product: true } } },
        });

        if (leg.method === "ON_ACCOUNT" || leg.method === "INSTALLMENT") {
          // Both veresiye and taksitli legs create a DEBIT ledger entry — this is what
          // the credit-limit check above (customer.accountEntries) and the customer's
          // net-balance display rely on, regardless of the separate installment schedule.
          await tx.accountEntry.create({
            data: {
              customerId,
              type: "DEBIT",
              amount: legAmount,
              description: `${transaction.transactionNo} no'lu POS satış borcu${leg.method === "INSTALLMENT" ? ` (${leg.installmentCount || 1} Taksit)` : ""}`,
            },
          });
          if (leg.method === "INSTALLMENT") {
            const count = leg.installmentCount || 1;
            const installments = buildInstallmentSchedule(legAmount, count);
            await saveInstallmentSale(
              tenantId,
              {
                id: localId("inst-sale"),
                transactionNo,
                customerId,
                totalAmount: legAmount,
                installmentCount: count,
                interestRate: leg.interestRate || 0,
                remainingAmount: legAmount,
                createdAt: new Date().toISOString(),
                installments,
              },
              tx,
            );
            installmentsToReturn = installments;
          }
        } else if (leg.bankAccountId) {
          const bank = await tx.bankAccount.findFirst({ where: { id: leg.bankAccountId, tenantId } });
          if (!bank) throw new CheckoutError("Seçilen kasa/banka hesabı bulunamadı.", "NOT_FOUND", 404);
          await tx.bankAccount.update({
            where: { id: leg.bankAccountId },
            data: { balance: { increment: legAmount } },
          });
        }

        createdLegs.push({ transaction, leg });
      }

      return { createdLegs, groupTransactionNo };
    }, CHECKOUT_TX_OPTIONS);

    const { createdLegs, groupTransactionNo } = result;
    const primaryTransaction = createdLegs[0].transaction;

    await writeAuditLog({
      action: "POS_CHECKOUT",
      entityType: "Transaction",
      entityId: primaryTransaction.id,
      actorUserId: auth.user?.userId,
      tenantId: auth.user?.tenantId ?? null,
      customerId: primaryTransaction.customerId ?? undefined,
      detail: `${groupTransactionNo} / ${totalFinalAmount.toString()}${isSplit ? ` / ${legs.length} bacak` : ""}`,
    }).catch((error) => {
      // Satış kesinleşti; denetim kaydı hatası kasiyere "satış başarısız" dememeli.
      console.error("[pos-checkout] denetim kaydı yazılamadı", error);
    });

    return ok({
      transactionId: primaryTransaction.id,
      transactionNo: groupTransactionNo,
      groupNo: isSplit ? groupTransactionNo : null,
      paymentMethod: primaryMethod,
      totalAmount: totalFinalAmount,
      relatedBuybackId: relatedBuybackId ?? null,
      tradeInRef: tradeInRef ?? null,
      items: primaryTransaction.items.map((i: any) => ({
        productName: i.product.name,
        quantity: i.quantity,
        lineTotal: Number(i.lineTotal),
      })),
      payments: createdLegs.map(({ leg }) => ({
        method: leg.method,
        amount: legFinalAmount(leg),
        bankAccountId: leg.bankAccountId ?? null,
        installmentCount: leg.installmentCount ?? null,
        interestRate: leg.interestRate ?? null,
      })),
      installments: installmentsToReturn,
    }, 201, "Satış tamamlandı");
  } catch (error) {
    if (error instanceof CheckoutError) return fail(error.message, error.code, error.status);
    console.error("[pos-checkout]", error);
    return fail(getErrorMessage(error), getErrorCode(error), getErrorStatus(error));
  }
}
