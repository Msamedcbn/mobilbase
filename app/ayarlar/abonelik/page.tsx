"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ANNUAL_DISCOUNT_PCT, PLAN_PRICE_TRY, type BillingCycle } from "@/lib/subscription-plans";
import { dateOnly, daysBetween, todayIso } from "@/lib/studio-date";

type LedgerRow = {
  id: string;
  type: "CHARGE" | "COLLECTION";
  amount: number;
  description: string;
  date: string | null;
  dueDate: string | null;
  status: string | null;
};
type Subscription = {
  isTrial: boolean;
  isFrozen: boolean;
  licenseStart: string | null;
  licenseEnd: string | null;
  branchLimit: number | null;
  smsQuota: number;
  smsUsed: number;
  subscribed: boolean;
  subscriptionStatus: string | null;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  modules: Record<string, boolean>;
  billingLedger: LedgerRow[];
};

const MODULES: Record<string, string> = {
  pos: "Satış (POS)",
  repairs: "Teknik servis",
  stock: "Stok",
  invoicing: "Finans ve faturalama",
  buyback: "İkinci el alım",
};
const PROBLEM_STATUS: Record<string, string> = {
  past_due: "Son ödemeniz alınamadı. Kartınızı aboneliği yönet ekranından güncelleyin.",
  unpaid: "Aboneliğinizin ödemesi alınamadı. Kartınızı aboneliği yönet ekranından güncelleyin.",
  incomplete: "Ödemeniz henüz tamamlanmadı.",
  paused: "Aboneliğiniz duraklatılmış.",
};
const CYCLES: { value: BillingCycle; label: string; unit: string }[] = [
  { value: "monthly", label: "Aylık", unit: "ay" },
  { value: "annual", label: `Yıllık (%${ANNUAL_DISCOUNT_PCT} indirimli)`, unit: "yıl" },
];

const dayLabel = (value: string | null) =>
  value ? new Date(`${dateOnly(value)}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "-";
const money = (value: number) => `${value.toLocaleString("tr-TR")} TL`;

function licenceSummary(info: Subscription) {
  const end = info.periodEnd ?? info.licenseEnd;
  const left = end ? daysBetween(todayIso(), dateOnly(end)) : null;
  const name = info.isTrial ? "Deneme süreniz" : "Lisansınız";
  if (left === null) return { title: "Lisans tarihi girilmemiş", detail: "Bitiş tarihini öğrenmek için destekle yazışın." };
  if (left < 0) return { title: `${name} ${-left} gün önce bitti`, detail: `Bitiş tarihi ${dayLabel(end)}.` };
  const detail = info.subscribed && !info.cancelAtPeriodEnd ? `${dayLabel(end)} tarihinde kendiliğinden yenilenecek.` : `${dayLabel(end)} tarihinde bitecek.`;
  return { title: left === 0 ? `${name} bugün bitiyor` : `${name} ${left} gün daha geçerli`, detail };
}

export default function SubscriptionPage() {
  const [info, setInfo] = useState<Subscription | null>(null);
  const [error, setError] = useState("");
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [opening, setOpening] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/tenant/subscription");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setInfo(json);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Abonelik bilgileri yüklenemedi.");
    }
  }, []);

  useEffect(() => {
    void load();
    if (!window.location.search.includes("success=1")) return;
    toast.success("Ödemeniz alındı. Aboneliğiniz birazdan güncellenir.");
    const timer = setTimeout(load, 3000);
    return () => clearTimeout(timer);
  }, [load]);

  /** Ödeme ve yönetim sayfaları yeni sekmede açılır; kullanıcı dönünce bilgiler yenilenir. */
  async function openPayment(request: () => Promise<Response>, key: "checkoutUrl" | "portalUrl") {
    setOpening(true);
    try {
      const res = await request();
      const json = await res.json();
      if (!res.ok || !json[key]) {
        toast.error(json.error ?? "Ödeme sayfası açılamadı.", { description: json.hint });
        return;
      }
      window.open(json[key], "_blank");
      window.addEventListener("focus", () => void load(), { once: true });
    } catch {
      toast.error("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.");
    } finally {
      setOpening(false);
    }
  }
  const subscribe = () =>
    openPayment(
      () =>
        fetch("/api/subscriptions/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cycle }),
        }),
      "checkoutUrl",
    );
  const manage = () => openPayment(() => fetch("/api/subscriptions/portal"), "portalUrl");

  if (!info) {
    return (
      <section>
        <div className="page-head"><h1>Abonelik</h1></div>
        <div className="panel">
          {error ? (
            <div className="empty-box" role="alert">
              <p>{error}</p>
              <button type="button" className="plain-btn mt-3" onClick={() => void load()}>Yeniden dene</button>
            </div>
          ) : (
            <div className="empty-box" aria-live="polite">Abonelik bilgileri yükleniyor…</div>
          )}
        </div>
      </section>
    );
  }

  const licence = licenceSummary(info);
  const problem = info.isFrozen
    ? "Hesabınız ödeme beklediği için durduruldu. Ödemeniz ulaşınca yeniden açılır."
    : PROBLEM_STATUS[info.subscriptionStatus ?? ""];
  const ledger = [...info.billingLedger].reverse();
  const unit = CYCLES.find((c) => c.value === cycle)!.unit;

  return (
    <section>
      <div className="page-head"><h1>Abonelik</h1></div>
      {problem && <p role="alert" className="notice mb-4">{problem}</p>}

      <div className="panel mb-4 flex flex-wrap items-center justify-between gap-6 p-5">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">{licence.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{licence.detail}</p>
        </div>
        {info.subscribed ? (
          <button type="button" className="primary-btn" disabled={opening} onClick={manage}>{opening ? "Açılıyor…" : "Aboneliği yönet"}</button>
        ) : (
          <div className="grid gap-3">
            <div className="segments" role="group" aria-label="Ödeme sıklığı">
              {CYCLES.map((c) => (
                <button key={c.value} type="button" aria-pressed={cycle === c.value} onClick={() => setCycle(c.value)}>{c.label}</button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-5">
              <p className="text-slate-600">
                <b className="text-xl text-slate-900">{money(PLAN_PRICE_TRY[cycle])}</b> / {unit}
              </p>
              <button type="button" className="primary-btn" disabled={opening} onClick={subscribe}>{opening ? "Açılıyor…" : "Abone ol"}</button>
            </div>
            <p className="text-xs text-slate-600">Güvenli ödeme sayfası yeni sekmede açılır.</p>
          </div>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="panel-title">Paketiniz</h2>
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2.5 text-sm">
            {Object.entries(MODULES).map(([key, label]) => (
              <Row key={key} label={label} value={info.modules[key] ? "Açık" : "Kapalı"} muted={!info.modules[key]} />
            ))}
            {info.branchLimit && <Row label="Açabileceğiniz şube" value={String(info.branchLimit)} />}
            {info.smsQuota > 0 && <Row label="Kullanılan SMS" value={`${info.smsUsed.toLocaleString("tr-TR")} / ${info.smsQuota.toLocaleString("tr-TR")}`} />}
            <Row label="Başlangıç" value={dayLabel(info.licenseStart)} />
          </dl>
        </div>

        <div className="panel p-5">
          <h2 className="panel-title">Borç ve ödemeler</h2>
          {ledger.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">Henüz borç ya da ödeme kaydı yok.</p>
          ) : (
            <ul className="activity-list">
              {ledger.map((entry) => (
                <li key={entry.id}>
                  <b>{entry.description || (entry.type === "CHARGE" ? "Borç" : "Ödeme")}</b>
                  <span className="whitespace-nowrap font-semibold tabular-nums">{entry.type === "COLLECTION" ? "+" : ""}{money(entry.amount)}</span>
                  <p>
                    {entry.type === "COLLECTION"
                      ? `Ödendi, ${dayLabel(entry.date)}`
                      : `${entry.status === "PAID" ? "Kapandı" : "Ödeme bekliyor"}, vadesi ${dayLabel(entry.dueDate ?? entry.date)}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <>
      <dt className="text-slate-600">{label}</dt>
      <dd className={`text-right font-medium ${muted ? "text-slate-500" : "text-slate-900"}`}>{value}</dd>
    </>
  );
}
