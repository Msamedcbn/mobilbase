"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { AlertsResponse } from "@/app/api/alerts/route";
import { dateOnly, daysBetween, todayIso } from "@/lib/studio-date";

type Row = { id: string; title: string; detail: string; alert: string };

const money = (value: number) => `${value.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL`;
const late = (dueDate: string) => `${daysBetween(dateOnly(dueDate), todayIso())} gün gecikti`;
const dayLabel = (date: string) =>
  new Date(`${dateOnly(date)}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

function toGroups(data: AlertsResponse): { title: string; href: string; empty: string; rows: Row[] }[] {
  return [
    {
      title: "Kritik stok",
      href: "/stok",
      empty: "Azalan ürün yok.",
      rows: data.criticalStock.map((a) => ({
        id: a.id,
        title: a.name,
        detail: `Stok kodu ${a.sku}, uyarı sınırı ${a.minThreshold}`,
        alert: a.quantity > 0 ? `${a.quantity} adet kaldı` : "Tükendi",
      })),
    },
    {
      title: "Gecikmiş taksit",
      href: "/taksit-yonetimi",
      empty: "Gecikmiş taksit yok.",
      rows: data.overdueInstallments.map((a) => ({
        id: a.id,
        title: a.customerName ?? "Müşterisi silinmiş satış",
        detail: `${a.installmentNo}. taksit, ${money(a.amount)}, vadesi ${dayLabel(a.dueDate)}`,
        alert: late(a.dueDate),
      })),
    },
    {
      title: "Gecikmiş veresiye",
      href: "/musteriler-veresiye",
      empty: "Gecikmiş veresiye yok.",
      rows: data.overdueCredit.map((a) => ({
        id: a.id,
        title: a.customerName,
        detail: `Borç ${money(a.balance)}, vadesi ${dayLabel(a.dueDate)}`,
        alert: late(a.dueDate),
      })),
    },
  ];
}

export default function AlertsPage() {
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/alerts");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Uyarılar yüklenemedi.");
    }
  }, []);

  useEffect(() => void load(), [load]);

  const groups = data ? toGroups(data) : [];
  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Uyarılar</h1>
          <p>Azalan ürünler ve vadesi geçen ödemeler.</p>
        </div>
      </div>
      {error ? (
        <div className="panel">
          <div className="empty-box" role="alert">
            <p>{error}</p>
            <button type="button" className="plain-btn mt-3" onClick={() => void load()}>Yeniden dene</button>
          </div>
        </div>
      ) : !data ? (
        <div className="panel"><div className="empty-box" aria-live="polite">Uyarılar yükleniyor…</div></div>
      ) : groups.every((g) => g.rows.length === 0) ? (
        <div className="panel"><div className="empty-box">Şu anda ilgilenmeniz gereken bir uyarı yok.</div></div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {groups.map((g) => (
            <div key={g.title} className="panel p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="panel-title">{g.title} ({g.rows.length})</h2>
                {g.rows.length > 0 && <Link href={g.href} className="text-link">Aç</Link>}
              </div>
              {g.rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-600">{g.empty}</p>
              ) : (
                <ul className="activity-list max-h-[420px] overflow-y-auto">
                  {g.rows.map((row) => (
                    <li key={row.id}>
                      <b>{row.title}</b>
                      <span className="text-sm font-medium text-rose-700">{row.alert}</span>
                      <p>{row.detail}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
