import Link from "next/link";
import { ShopIcon } from "@/components/shop/icons";
import { getEffectiveTenantId, getSessionUser } from "@/lib/auth";
import { accessOf, canOpen, canSeeFinance } from "@/lib/shop-nav";
import { getShopOverview, getStockQuantity } from "@/lib/shop-records";

export const dynamic = "force-dynamic";

const ACTIONS = [
  { title: "Satış yap", desc: "Kasa ekranını açar", href: "/pos" },
  { title: "Servis kaydı aç", desc: "Arızalı cihazı teslim alın", href: "/tamir-takip" },
  { title: "Teklif hazırla", desc: "Kurumsal müşteriye fiyat verin", href: "/kurumsal-teklifler" },
  { title: "Toptan işlem gir", desc: "Alış, satış veya transfer", href: "/toptan-alim-satis" },
  { title: "Gider ekle", desc: "Kira, fatura, maaş ve diğerleri", href: "/giderler" },
  { title: "IMEI sorgula", desc: "Cihazın geçmişini görün", href: "/seri-no-takip" },
];

export default async function QuickManagementPage() {
  const user = getSessionUser();
  const access = user ? accessOf(user) : null;
  const finance = access !== null && canSeeFinance(access);
  const number = (value: number) => Math.round(value).toLocaleString("tr-TR");

  let stats: Array<{ label: string; value: string; href: string }> | null = null;
  try {
    const tenantId = await getEffectiveTenantId(user);
    const [overview, stock] = await Promise.all([getShopOverview(tenantId, "day"), getStockQuantity(tenantId)]);
    stats = [
      ...(finance ? [{ label: "Bugünkü gelir", value: `${number(overview.income)} TL`, href: "/dashboard?period=day" }] : []),
      { label: "Açık servis", value: number(overview.openRepairs), href: "/tamir-takip" },
      { label: "Stoktaki ürün adedi", value: number(stock), href: "/stok" },
      { label: "Açık veresiye", value: `${number(overview.receivable)} TL`, href: "/musteriler-veresiye" },
    ].filter((s) => canOpen(access, s.href));
  } catch (error) {
    console.error("Hızlı yönetim verileri okunamadı:", error);
  }

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Hızlı Yönetim</h1>
          <p>Günün durumu ve en sık yapılan işlemler.</p>
        </div>
      </div>
      {stats === null ? (
        <p className="notice" role="alert">Özet şu anda okunamıyor. Aşağıdaki işlemleri kullanmaya devam edebilirsiniz.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="panel stat-link">
              <span>{s.label}</span>
              <b>{s.value}</b>
            </Link>
          ))}
        </div>
      )}
      <h2 className="panel-title mb-3 mt-7">İşlem başlat</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ACTIONS.filter((a) => canOpen(access, a.href)).map((a) => (
          <Link key={a.href} href={a.href} target={a.href === "/pos" ? "_blank" : undefined} className="panel action-link">
            <ShopIcon name={a.href} size={22} />
            <span>
              <b>{a.title}</b>
              {a.desc}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
