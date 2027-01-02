"use client";

import { useState } from "react";
import { toast } from "sonner";

const STATUSES = {
  DRAFT: "Teklif verildi",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  COMPLETED: "Tamamlandı",
};

export type BuybackRow = {
  id: string;
  customerName: string;
  deviceName: string;
  offeredPrice: number;
  agreedPrice: number | null;
  status: keyof typeof STATUSES;
};

export function BuybackTableClient({ initialItems }: { initialItems: BuybackRow[] }) {
  const [saved, setSaved] = useState(initialItems);
  const [items, setItems] = useState(initialItems);
  const [savingId, setSavingId] = useState<string | null>(null);

  const update = (id: string, patch: Partial<BuybackRow>) =>
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  async function save(item: BuybackRow) {
    setSavingId(item.id);
    try {
      const res = await fetch(`/api/buybacks/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: item.status, agreedPrice: item.agreedPrice }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setSaved((prev) => prev.map((row) => (row.id === item.id ? item : row)));
      toast.success("Kayıt güncellendi.");
    } catch (e) {
      toast.error((e instanceof Error && e.message) || "Kayıt güncellenemedi.");
    } finally {
      setSavingId(null);
    }
  }

  if (items.length === 0) return <div className="panel"><div className="empty-box">Henüz ikinci el kaydı yok.</div></div>;

  return (
    <div className="panel">
      <table className="data-table">
        <thead>
          <tr>
            <th>Müşteri</th>
            <th>Cihaz</th>
            <th>Teklif</th>
            <th>Anlaşılan fiyat (TL)</th>
            <th>Durum</th>
            <th><span className="sr-only">Kaydet</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const before = saved.find((row) => row.id === item.id);
            const changed = before?.status !== item.status || before?.agreedPrice !== item.agreedPrice;
            return (
              <tr key={item.id}>
                <td>{item.customerName}</td>
                <td>{item.deviceName}</td>
                <td className="whitespace-nowrap">{item.offeredPrice.toLocaleString("tr-TR")} TL</td>
                <td className="min-w-[150px]">
                  <input
                    className="field"
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={`${item.deviceName} için anlaşılan fiyat`}
                    value={item.agreedPrice ?? ""}
                    onChange={(e) => update(item.id, { agreedPrice: e.target.value === "" ? null : Number(e.target.value) })}
                  />
                </td>
                <td className="min-w-[170px]">
                  <select
                    className="field"
                    aria-label={`${item.deviceName} için durum`}
                    value={item.status}
                    onChange={(e) => update(item.id, { status: e.target.value as BuybackRow["status"] })}
                  >
                    {Object.entries(STATUSES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                  </select>
                </td>
                <td>
                  <button type="button" className="primary-btn" disabled={!changed || savingId === item.id} onClick={() => void save(item)}>
                    {savingId === item.id ? "Kaydediliyor…" : "Kaydet"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
