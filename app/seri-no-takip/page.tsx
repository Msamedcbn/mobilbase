"use client";

import { useState } from "react";
import { recordStatusLabel, repairNoteText } from "@/lib/shop-labels";

type HistoryEvent = {
  id: string;
  date: string;
  title: string;
  status: string;
  detail: string;
  note: string;
  costs?: { laborCost: number; partCost: number; totalCost: number };
};
type StockRow = {
  id: string;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  purchasePrice?: number;
  purchaseDocType?: string | null;
  purchaseDocNo?: string | null;
  condition?: string | null;
  purchaseDate?: string | null;
};
type SearchResult = {
  device: { brand: string; model: string; imei: string | null; serialNumber: string | null; storage: string | null; color: string | null } | null;
  customer: { fullName: string; phone: string; email: string | null } | null;
  stockItems: StockRow[];
  history: HistoryEvent[];
};

const money = (value: number) => `${Number(value).toLocaleString("tr-TR")} TL`;
const day = (value: string) => new Date(value).toLocaleDateString("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });

export default function SerialNumberTrackingPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const res = await fetch(`/api/devices/track?query=${encodeURIComponent(query.trim())}`);
      const json = await res.json();
      if (res.status === 404) setError("Bu numarayla kayıtlı cihaz yok. Numarayı kontrol edip yeniden deneyin.");
      else if (!res.ok) setError(json.error || "Cihaz aranamadı.");
      else setResult(json);
    } catch {
      setError("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Seri No / IMEI Takip</h1>
          <p>Bir cihazın alışından satışına kadar bütün hareketleri.</p>
        </div>
      </div>

      <form onSubmit={search} className="mb-4 flex max-w-xl flex-wrap items-end gap-3">
        <label className="form-label min-w-[220px] flex-1">
          IMEI ya da seri numarası
          <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} required />
        </label>
        <button type="submit" disabled={loading} className="primary-btn">{loading ? "Aranıyor…" : "Ara"}</button>
      </form>

      {error && <div className="panel"><div className="empty-box" role="alert">{error}</div></div>}

      {result && (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className="panel p-5 lg:order-2">
            <h2 className="panel-title">
              {result.device ? `${result.device.brand} ${result.device.model}` : (result.stockItems[0]?.name ?? "Cihaz")}
            </h2>
            {result.device && (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <Fact label="IMEI" value={result.device.imei} />
                <Fact label="Seri no" value={result.device.serialNumber} />
                <Fact label="Hafıza" value={result.device.storage} />
                <Fact label="Renk" value={result.device.color} />
                <Fact label="Sahibi" value={result.customer?.fullName} />
                <Fact label="Telefon" value={result.customer?.phone} />
                <Fact label="E-posta" value={result.customer?.email} />
              </dl>
            )}
            {result.stockItems.map((s) => (
              <div key={s.id} className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Stok kaydı: {s.name}</h3>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <Fact label="Stok kodu" value={s.sku} />
                  <Fact label="Adet" value={String(s.quantity)} />
                  <Fact label="Durum" value={s.condition} />
                  <Fact label="Alış" value={s.purchasePrice ? money(s.purchasePrice) : null} />
                  <Fact label="Alış tarihi" value={s.purchaseDate ? day(s.purchaseDate) : null} />
                  <Fact label="Belge" value={[s.purchaseDocType, s.purchaseDocNo].filter(Boolean).join(" ")} />
                </dl>
              </div>
            ))}
          </div>

          <div className="panel p-5 lg:col-span-2">
            <h2 className="panel-title">Hareketler</h2>
            {result.history.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Bu cihaz için hareket yok.</p>
            ) : (
              <ol className="activity-list">
                {result.history.map((event) => {
                  const status = recordStatusLabel(event.status);
                  const note = repairNoteText(event.note);
                  return (
                    <li key={event.id} className="border-t border-slate-200 pt-3 first:border-0 first:pt-0">
                      <b>{event.title}{status && `: ${status}`}</b>
                      <time dateTime={event.date}>{day(event.date)}</time>
                      <p>{event.detail}</p>
                      {event.costs && (
                        <p>
                          İşçilik {money(event.costs.laborCost)}, parça {money(event.costs.partCost)}, toplam{" "}
                          <strong className="text-slate-900">{money(event.costs.totalCost)}</strong>
                        </p>
                      )}
                      {note && <p>Not: {note}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <>
      <dt className="text-slate-600">{label}</dt>
      <dd className="text-right font-medium text-slate-900 [overflow-wrap:anywhere]">{value}</dd>
    </>
  );
}
