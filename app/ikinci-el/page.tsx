import { getEffectiveTenantId, getSessionUser } from "@/lib/auth";
import { listBuybackDeals } from "@/lib/shop-records";
import { BuybackTableClient, type BuybackRow } from "./buyback-table-client";

export const dynamic = "force-dynamic";

export default async function BuybackListPage() {
  const tenantId = await getEffectiveTenantId(getSessionUser());
  let rows: BuybackRow[] | null = null;
  try {
    rows = (await listBuybackDeals(tenantId)).map((deal) => ({
      id: deal.id,
      customerName: deal.customer?.fullName ?? "-",
      deviceName: `${deal.device?.brand ?? ""} ${deal.device?.model ?? ""}`.trim() || "-",
      offeredPrice: Number(deal.offeredPrice),
      agreedPrice: deal.agreedPrice == null ? null : Number(deal.agreedPrice),
      status: deal.status,
    }));
  } catch (error) {
    console.error("[ikinci-el] liste okunamadı", error);
  }

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>İkinci El İşlemleri</h1>
          <p>Müşterilerden alınan son 50 cihaz. Anlaşılan fiyatı ve durumu buradan güncelleyin.</p>
        </div>
      </div>
      {rows ? (
        <BuybackTableClient initialItems={rows} />
      ) : (
        <div className="panel"><div className="empty-box" role="alert">Kayıtlar şu anda okunamıyor. Sayfayı biraz sonra yenileyin.</div></div>
      )}
    </section>
  );
}
