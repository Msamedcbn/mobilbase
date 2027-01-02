"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { addDays, todayIso } from "@/lib/studio-date";

type Period = "day" | "week" | "month" | "all";

const PRESETS: { key: Period; label: string }[] = [
  { key: "day", label: "Bugün" },
  { key: "week", label: "Son 7 gün" },
  { key: "month", label: "Bu ay" },
  { key: "all", label: "Tümü" },
];


export function VeriAnaliziFilters({
  selectedPeriod,
  isCustomRange,
  fromValue,
  toValue,
  compareEnabled,
}: {
  selectedPeriod: Period;
  isCustomRange: boolean;
  fromValue: string;
  toValue: string;
  compareEnabled: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showCustom, setShowCustom] = useState(isCustomRange);
  const [from, setFrom] = useState(fromValue);
  const [to, setTo] = useState(toValue || todayIso());
  const [compare, setCompare] = useState(compareEnabled);

  function goToPreset(period: Period) {
    setShowCustom(false);
    router.push(`/veri-analizi?period=${period}`);
  }

  function goToQuickCompare(kind: "week" | "year") {
    setShowCustom(false);
    const today = todayIso();
    const weekday = (new Date(today).getUTCDay() + 6) % 7;
    const start = kind === "week" ? addDays(today, -weekday) : `${today.slice(0, 4)}-01-01`;
    const params = new URLSearchParams();
    params.set("from", start);
    params.set("to", today);
    params.set("compare", "1");
    router.push(`/veri-analizi?${params.toString()}`);
  }

  function applyCustomRange(e: React.FormEvent) {
    e.preventDefault();
    if (!from) return;
    const params = new URLSearchParams();
    params.set("from", from);
    params.set("to", to || todayIso());
    if (compare) params.set("compare", "1");
    router.push(`/veri-analizi?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3 lg:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <div className="segments" role="group" aria-label="Dönem">
          {PRESETS.map((p) => (
            <button key={p.key} type="button" aria-pressed={!isCustomRange && !showCustom && selectedPeriod === p.key} onClick={() => goToPreset(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        <button type="button" className="plain-btn" aria-expanded={showCustom} onClick={() => setShowCustom((v) => !v)}>
          Tarih seç
        </button>
      </div>

      {showCustom && (
        <form onSubmit={applyCustomRange} className="panel grid gap-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="form-label">
              Başlangıç
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} required className="field" />
            </label>
            <label className="form-label">
              Bitiş
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="field" />
            </label>
            <button type="submit" className="primary-btn">Uygula</button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
            Önceki aynı uzunlukta dönemle karşılaştır
          </label>
          <div className="flex flex-wrap gap-4">
            <button type="button" className="text-link" onClick={() => goToQuickCompare("week")}>Bu haftayı karşılaştır</button>
            <button type="button" className="text-link" onClick={() => goToQuickCompare("year")}>Bu yılı karşılaştır</button>
          </div>
        </form>
      )}
    </div>
  );
}
