import { Suspense } from "react";
import Link from "next/link";
import { DashboardClock } from "@/components/dashboard-clock";
import { MobileQuickGrid } from "@/components/mobile-quick-grid";
import { BarChart } from "@/components/shop/bar-chart";
import { ShopIcon } from "@/components/shop/icons";
import { Weather } from "@/components/shop/weather";
import { auditActionLabel } from "@/lib/audit-labels";
import { getEffectiveTenantId, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { accessOf, canOpen, canSeeFinance, hasModule, isManager, navItem } from "@/lib/shop-nav";
import { greetingFor, type MetricPeriod, type ShopOverview } from "@/lib/shop-overview";
import { getShopOverview } from "@/lib/shop-records";

export const dynamic = "force-dynamic";

const PERIODS: Array<{ key: MetricPeriod; label: string; previous: string }> = [
  { key: "day", label: "Bugün", previous: "düne göre" },
  { key: "week", label: "Son 7 gün", previous: "önceki 7 güne göre" },
  { key: "month", label: "Bu ay", previous: "geçen ayın aynı gününe göre" },
];
const SHORTCUTS = ["/pos", "/tamir-takip", "/stok", "/giderler", "/musteriler-veresiye", "/seri-no-takip"].map(navItem);
const INCOME = "rgb(var(--blue-600))";
const COLLECTED = "#bd7d08";
const EXPENSE = "#e0683c";

const money = (value: number) => `${Math.round(value).toLocaleString("tr-TR")} TL`;
const dateText = (value: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", ...options }).format(value);
/** "2027-01-15" biçimindeki gün; öğlen saati, dilim farkının günü kaydırmasını önler. */
const dayText = (iso: string, options: Intl.DateTimeFormatOptions) => dateText(new Date(`${iso}T12:00:00Z`), options);

function Figure({ label, value, change, previous, lowerIsBetter }: { label: string; value: number; change: number | null; previous: string; lowerIsBetter?: boolean }) {
  const good = change !== null && (lowerIsBetter ? change <= 0 : change >= 0);
  return (
    <div className="figure">
      <dt>{label}</dt>
      <dd>{money(value)}</dd>
      <p>
        {change === null ? (
          "Karşılaştırılacak kayıt yok"
        ) : (
          <>
            <b className={good ? "text-emerald-700" : "text-rose-700"}>
              %{Math.abs(change).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} {change >= 0 ? "artış" : "düşüş"}
            </b>{" "}
            {previous}
          </>
        )}
      </p>
    </div>
  );
}

async function recentActivity(tenantId: string | null) {
  if (isDbDisabledMode()) return [];
  return prisma.auditLog.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: 6,
    select: { id: true, action: true, detail: true, createdAt: true },
  });
}

export default async function DashboardPage({ searchParams }: { searchParams?: { period?: string } }) {
  const now = new Date();
  const period = PERIODS.find((p) => p.key === searchParams?.period) ?? PERIODS[2];
  const user = getSessionUser();
  const access = user ? accessOf(user) : null;
  const finance = access !== null && canSeeFinance(access);
  const manager = access !== null && isManager(access.role);

  let overview: ShopOverview | null = null;
  let activity: Awaited<ReturnType<typeof recentActivity>> = [];
  try {
    const tenantId = await getEffectiveTenantId(user);
    [overview, activity] = await Promise.all([
      getShopOverview(tenantId, period.key, now),
      manager ? recentActivity(tenantId) : Promise.resolve([]),
    ]);
  } catch (error) {
    console.error("Ana sayfa verileri okunamadı:", error);
  }

  const firstName = user?.fullName?.split(" ")[0];
  const todos = overview?.todos.filter((t) => canOpen(access, t.href)) ?? [];
  const shortcuts = SHORTCUTS.filter((s) => canOpen(access, s.href));

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>{[greetingFor(now), firstName].filter(Boolean).join(", ")}</h1>
          <p className="flex flex-wrap gap-x-4">
            <span>{dateText(now, { weekday: "long", day: "numeric", month: "long" })}</span>
            <DashboardClock />
            <Suspense fallback={null}><Weather /></Suspense>
          </p>
        </div>
        {hasModule(access, "stock") && (
          <form action="/stok" role="search" className="search-box">
            <input type="hidden" name="tab" value="inventory" />
            <ShopIcon name="ara" />
            <input type="search" name="q" className="field" aria-label="Stokta ara" placeholder="IMEI, barkod veya ürün adı" />
          </form>
        )}
      </div>

      {isDbDisabledMode() && (
        <p className="notice mb-4">Deneme ortamındasınız. Kayıtlar gerçek veritabanına yazılmaz.</p>
      )}

      <div className="mb-6 md:hidden"><MobileQuickGrid /></div>

      {!overview ? (
        <div className="panel p-6">
          <h2 className="panel-title">Veriler şu anda okunamıyor</h2>
          <p className="muted mt-1">Kayıtlarınız duruyor, yalnızca özet hesaplanamadı. Birkaç dakika sonra yeniden deneyin.</p>
          <a href="/dashboard" className="primary-btn mt-4">Yeniden dene</a>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {finance && (
            <div id="dashboard-kpi" className="panel p-5 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="panel-title">Kasa özeti</h2>
                <nav className="segments" aria-label="Dönem">
                  {PERIODS.map((p) => (
                    <Link key={p.key} href={`/dashboard?period=${p.key}`} scroll={false} aria-current={p.key === period.key ? "true" : undefined}>
                      {p.label}
                    </Link>
                  ))}
                </nav>
              </div>
              <dl className="figures">
                <Figure label="Gelir gider farkı" value={overview.net} change={overview.changes.net} previous={period.previous} />
                <Figure label="Gelir" value={overview.income} change={overview.changes.income} previous={period.previous} />
                <Figure label="Gider" value={overview.expense} change={overview.changes.expense} previous={period.previous} lowerIsBetter />
                <Figure label="Veresiye tahsilatı" value={overview.collected} change={overview.changes.collected} previous={period.previous} />
              </dl>
            </div>
          )}

          <div id={finance ? undefined : "dashboard-kpi"} className="panel p-5 lg:order-2">
            <h2 className="panel-title">Yapılacaklar</h2>
            {todos.length === 0 ? (
              <p className="muted mt-2">Bekleyen iş yok.</p>
            ) : (
              <ul className="link-list">
                {todos.map((t) => (
                  <li key={t.text}>
                    <Link href={t.href}>{t.text}<ShopIcon name="ileri" size={16} className="ml-auto" /></Link>
                  </li>
                ))}
              </ul>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-200 pt-4">
              {hasModule(access, "repairs") && <div className="figure small"><dt>Açık servis</dt><dd>{overview.openRepairs}</dd></div>}
              <div className="figure small"><dt>Kayıtlı müşteri</dt><dd>{overview.customerCount.toLocaleString("tr-TR")}</dd></div>
            </dl>
          </div>

          {finance && (
            <div className="panel p-5 lg:order-1 lg:col-span-2">
              <h2 className="panel-title">Son 7 günün geliri</h2>
              <BarChart
                caption="Son 7 günün geliri ve veresiye tahsilatı"
                series={[{ name: "Gelir", color: INCOME }, { name: "Veresiye tahsilatı", color: COLLECTED }]}
                rows={overview.days.map((d) => ({
                  label: dayText(d.date, { weekday: "short" }),
                  title: dayText(d.date, { day: "numeric", month: "long", weekday: "long" }),
                  values: [d.income, d.collected],
                }))}
              />
            </div>
          )}

          {finance && (
            <div className="panel p-5 lg:order-3 lg:col-span-2">
              <h2 className="panel-title">Son 6 ayın geliri ve gideri</h2>
              <BarChart
                caption="Son 6 ayın geliri ve gideri"
                series={[{ name: "Gelir", color: INCOME }, { name: "Gider", color: EXPENSE }]}
                rows={overview.months.map((m) => ({
                  label: dayText(`${m.month}-01`, { month: "short" }),
                  title: dayText(`${m.month}-01`, { month: "long", year: "numeric" }),
                  values: [m.income, m.expense],
                  note: `Net ${money(m.net)}`,
                }))}
              />
            </div>
          )}

          {hasModule(access, "stock") && (
            <div className="panel p-5 lg:order-4">
              <h2 className="panel-title">Stoktaki ürün çeşitleri</h2>
              {overview.categories.length === 0 ? (
                <p className="muted mt-2">Stokta ürün yok. <Link href="/stok" className="text-link">Ürün ekleyin</Link></p>
              ) : (
                <ul className="share-list">
                  {overview.categories.map((c) => (
                    <li key={c.category}>
                      <span>{c.category}</span>
                      <b>{c.count.toLocaleString("tr-TR")}</b>
                      <i style={{ width: `${(c.count / Math.max(...overview!.categories.map((x) => x.count))) * 100}%` }} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {manager && (
            <div className="panel p-5 lg:order-5 lg:col-span-2">
              <h2 className="panel-title">Son işlemler</h2>
              {activity.length === 0 ? (
                <p className="muted mt-2">Henüz işlem kaydı yok.</p>
              ) : (
                <ul className="activity-list">
                  {activity.map((a) => (
                    <li key={a.id}>
                      <b>{auditActionLabel(a.action)}</b>
                      <time dateTime={a.createdAt.toISOString()}>{dateText(a.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                      {a.detail && <p>{a.detail}</p>}
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/denetim-kayitlari" className="text-link mt-3 inline-block">Tüm kayıtlar</Link>
            </div>
          )}

          <nav className="panel hidden p-5 md:block lg:order-6" aria-label="Kısayollar">
            <h2 className="panel-title">Kısayollar</h2>
            <ul className="link-list">
              {shortcuts.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} target={s.newTab ? "_blank" : undefined}><ShopIcon name={s.href} size={16} />{s.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </section>
  );
}
