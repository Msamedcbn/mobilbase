"use client";

import { useEffect, useState } from "react";
import { ExportCsvButton } from "@/components/export-csv-button";
import { AUDIT_ACTIONS, auditActionLabel, auditEntityLabel } from "@/lib/audit-labels";
import { todayIso } from "@/lib/studio-date";

type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  detail: string | null;
  createdAt: string;
  actorUser: { fullName: string } | null;
  customer: { fullName: string } | null;
};
type Filters = { from: string; to: string; action: string };

const LIMIT = 500;
const NO_FILTER: Filters = { from: "", to: "", action: "" };
const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

export default function AuditLogPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [summary, setSummary] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(NO_FILTER);

  async function load(next: Filters) {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams(Object.entries(next).filter(([, value]) => value));
      const res = await fetch(`/api/audit-log?${query}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setEntries(json);
      if (next === NO_FILTER) setSummary(summarize(json));
    } catch (e) {
      setError((e instanceof Error && e.message) || "Kayıtlar getirilemedi.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(NO_FILTER);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<Filters>) => setFilters((prev) => ({ ...prev, ...patch }));
  const filtered = Object.values(filters).some(Boolean);

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Denetim Kayıtları</h1>
          <p>Kim, ne zaman, hangi işlemi yaptı.</p>
        </div>
        <ExportCsvButton
          rows={entries}
          filename="denetim-kayitlari"
          className="plain-btn disabled:opacity-50"
          columns={[
            { header: "Tarih", accessor: (r) => formatDateTime(r.createdAt) },
            { header: "İşlem", accessor: (r) => auditActionLabel(r.action) },
            { header: "Kayıt türü", accessor: (r) => auditEntityLabel(r.entityType) },
            { header: "Yapan", accessor: (r) => r.actorUser?.fullName ?? "" },
            { header: "İlgili müşteri", accessor: (r) => r.customer?.fullName ?? "" },
            { header: "Ayrıntı", accessor: (r) => r.detail ?? "" },
          ]}
        />
      </div>

      {summary.length > 0 && (
        <dl className="panel mb-4 grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          {summary.map((s) => (
            <div key={s.label} className="figure small">
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void load({ ...filters });
        }}
      >
        <label className="form-label">
          Başlangıç
          <input type="date" className="field" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label className="form-label">
          Bitiş
          <input type="date" className="field" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <label className="form-label">
          İşlem
          <select className="field" value={filters.action} onChange={(e) => set({ action: e.target.value })}>
            <option value="">Tümü</option>
            {Object.entries(AUDIT_ACTIONS).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="primary-btn">Filtrele</button>
        {filtered && (
          <button
            type="button"
            className="plain-btn"
            onClick={() => {
              setFilters(NO_FILTER);
              void load(NO_FILTER);
            }}
          >
            Temizle
          </button>
        )}
      </form>

      <div className="panel">
        {error ? (
          <div className="empty-box" role="alert">
            <p>{error}</p>
            <button type="button" className="plain-btn mt-3" onClick={() => void load(filters)}>Yeniden dene</button>
          </div>
        ) : loading ? (
          <div className="empty-box" aria-live="polite">Kayıtlar yükleniyor…</div>
        ) : entries.length === 0 ? (
          <div className="empty-box">{filtered ? "Bu filtreye uyan kayıt yok." : "Henüz kayıt yok. Satış, stok ve ayar değişiklikleri burada listelenir."}</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Tarih</th>
                <th>İşlem</th>
                <th>Kayıt türü</th>
                <th>Yapan</th>
                <th>Müşteri</th>
                <th>Ayrıntı</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                  <td className="whitespace-nowrap font-medium text-slate-900">{auditActionLabel(e.action)}</td>
                  <td className="whitespace-nowrap">{auditEntityLabel(e.entityType)}</td>
                  <td className="whitespace-nowrap">{e.actorUser?.fullName ?? "Sistem"}</td>
                  <td className="whitespace-nowrap">{e.customer?.fullName ?? "-"}</td>
                  <td className="min-w-[220px] [overflow-wrap:anywhere]">{e.detail ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {!loading && entries.length === LIMIT && (
        <p className="mt-3 text-sm text-slate-600">En yeni {LIMIT} kayıt gösteriliyor. Daha eskileri için tarih aralığı seçin.</p>
      )}
    </section>
  );
}

function summarize(entries: AuditEntry[]) {
  const today = todayIso();
  const day = (e: AuditEntry) => todayIso(new Date(e.createdAt));
  const todays = entries.filter((e) => day(e) === today);
  const month = entries.filter((e) => day(e).startsWith(today.slice(0, 7)));
  // Sunucu en çok LIMIT kayıt verir; sayı o sınıra dayanıyorsa tam sayıymış gibi gösterme.
  const count = (rows: AuditEntry[]) => `${rows.length}${rows.length === LIMIT ? "+" : ""}`;
  return [
    { label: "Bugün", value: count(todays) },
    { label: "Bugün silinen", value: count(todays.filter((e) => e.action.includes("DELETE"))) },
    { label: "Bugün değiştirilen", value: count(todays.filter((e) => e.action.includes("UPDATE"))) },
    { label: "Bu ay", value: count(month) },
  ];
}
