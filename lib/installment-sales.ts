import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { LocalStore } from "@/lib/local-store";

/**
 * Veritabanı modunda taksit planlarının kalıcı deposu.
 *
 * Planlar eskiden her modda data/local-store.json dosyasına yazılıyordu.
 * Vercel'de bu dosya salt okunur: satış veritabanına işlendikten sonra yazma
 * hatası alınıyor, kasiyer tamamlanmış satışı "başarısız" görüyordu. Her plan
 * artık PlatformSetting tablosunda tenant'a özel anahtarla ayrı satırdır.
 */
export type InstallmentSale = NonNullable<LocalStore["installmentSales"]>[number];

type Db = Prisma.TransactionClient | typeof prisma;

const prefix = (tenantId: string) => `installmentSale:${tenantId}:`;

export async function listInstallmentSales(tenantId: string | null | undefined, db: Db = prisma): Promise<InstallmentSale[]> {
  if (!tenantId) return [];
  const rows = await db.platformSetting.findMany({
    where: { key: { startsWith: prefix(tenantId) } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => row.value as unknown as InstallmentSale);
}

export async function saveInstallmentSale(tenantId: string, sale: InstallmentSale, db: Db = prisma) {
  const key = `${prefix(tenantId)}${sale.id}`;
  const value = { ...sale, tenantId } as unknown as Prisma.InputJsonValue;
  await db.platformSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

/** Satırı kilitleyerek okur; aynı taksidin iki kez tahsil edilmesini önler. */
export async function lockInstallmentSale(tenantId: string, saleId: string, tx: Prisma.TransactionClient): Promise<InstallmentSale | null> {
  const key = `${prefix(tenantId)}${saleId}`;
  const rows = await tx.$queryRaw<Array<{ value: unknown }>>`
    SELECT "value" FROM "PlatformSetting" WHERE "key" = ${key} FOR UPDATE
  `;
  return rows[0] ? (rows[0].value as InstallmentSale) : null;
}
