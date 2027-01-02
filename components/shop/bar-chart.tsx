"use client";

import { useState } from "react";

export type ChartRow = { label: string; title: string; values: number[]; note?: string };
type Props = { caption: string; series: Array<{ name: string; color: string }>; rows: ChartRow[] };

const money = (value: number) => `${Math.round(value).toLocaleString("tr-TR")} TL`;
const short = (value: number) => value.toLocaleString("tr-TR", { notation: "compact", maximumFractionDigits: 1 });

/** Eksenin üst sınırını okunur bir sayıya yuvarlar: 1, 2 veya 5 ile 10'un katı. */
function niceTop(value: number) {
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= value)!;
}

export function BarChart({ caption, series, rows }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...rows.flatMap((r) => r.values));
  if (max <= 0) return <p className="chart-empty">Bu dönemde kayıt yok. İlk satışınızla grafik dolmaya başlar.</p>;
  const top = niceTop(max);

  return (
    <figure>
      <ul className="chart-legend">
        {series.map((s) => (
          <li key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
      <div className="chart" onMouseLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((ratio) => (
          <span key={ratio} className="chart-grid" style={{ bottom: `${ratio * 100}%` }}>
            {short(top * ratio)}
          </span>
        ))}
        {rows.map((row, i) => (
          <button
            key={row.title}
            type="button"
            className="chart-col"
            aria-label={`${row.title}: ${row.values.map((v, s) => `${series[s].name} ${money(v)}`).join(", ")}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(i)}
          >
            {row.values.map((value, s) => (
              <i key={series[s].name} style={{ height: `${(value / top) * 100}%`, background: series[s].color }} />
            ))}
            {active === i && (
              <span className={`chart-tip${i >= rows.length / 2 ? " left" : ""}`}>
                <b>{row.title}</b>
                {row.values.map((value, s) => (
                  <span key={series[s].name}>
                    {series[s].name} <b>{money(value)}</b>
                  </span>
                ))}
                {row.note && <span>{row.note}</span>}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="chart-labels" aria-hidden="true">
        {rows.map((row) => <span key={row.title}>{row.label}</span>)}
      </div>
      <details className="chart-table">
        <summary>Tablo olarak göster</summary>
        <div className="overflow-x-auto">
          <table className="data-table">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                <th>Dönem</th>
                {series.map((s) => <th key={s.name}>{s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.title}>
                  <td>{row.title}</td>
                  {row.values.map((value, s) => <td key={series[s].name}>{money(value)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
