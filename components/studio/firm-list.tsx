"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { errorText } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { NewFirmDialog } from "@/components/studio/firm-actions";
import { Empty, FirmTag, LoadError, Money, PageHead, Skeleton } from "@/components/studio/ui";
import { openCharges } from "@/lib/studio-finance";
import { formatDate, relativeDay, searchKey } from "@/lib/studio-format";
import type { Firm } from "@/lib/studio-overview";
import { accessEnd, firmStatus, leadStage, STAGES, stageLabel } from "@/lib/studio-tenant";
import type { LeadStatus } from "@/lib/studio-crm";

type View = { firm: Firm; status: ReturnType<typeof firmStatus>; open: ReturnType<typeof openCharges> };

const FILTERS: Array<{ key: string; label: string; match: (v: View) => boolean }> = [
  { key: "hepsi", label: "Tümü", match: () => true },
  { key: "aktif", label: "Aktif", match: (v) => v.status === "ACTIVE" || v.status === "ENDING" },
  { key: "bitiyor", label: "Bitiyor", match: (v) => v.status === "ENDING" },
  { key: "bitti", label: "Süresi doldu", match: (v) => v.status === "EXPIRED" },
  { key: "borclu", label: "Gecikmiş ödeme", match: (v) => v.open.some((e) => e.overdue) },
  { key: "deneme", label: "Deneme", match: (v) => v.status === "TRIAL" },
  { key: "donduruldu", label: "Dondurulmuş", match: (v) => v.status === "FROZEN" },
  { key: "aday", label: "Aday", match: (v) => v.status === "LEAD" },
];

export function FirmList() {
  const { firms, today, isOwner } = useStudio();
  const router = useRouter();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const filter = FILTERS.find((f) => f.key === params.get("durum")) ?? FILTERS[0];
  const board = params.get("gorunum") === "pano";

  const show = (next: { durum?: string; gorunum?: string }) => {
    const query = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as string[][]).toString();
    router.replace(`/studio/portfolio${query ? `?${query}` : ""}`, { scroll: false });
  };

  const views: View[] = (firms.data ?? []).map((firm) => ({
    firm,
    status: firmStatus(firm.meta, today),
    open: openCharges(firm.meta.billingLedger, today),
  }));
  const needle = searchKey(query.trim());
  const digits = query.replace(/\D/g, "");
  const found = views.filter(({ firm }) => {
    if (!needle) return true;
    const text = searchKey([firm.fullName, firm.meta.authorizedPerson, firm.meta.city, firm.email ?? ""].join(" "));
    return text.includes(needle) || (digits.length > 2 && firm.phone.replace(/\D/g, "").includes(digits));
  });

  return (
    <>
      <PageHead title={board ? "Satış panosu" : "Firmalar"}>
        <div className="st-head-acts">
        <button className="st-btn" onClick={() => show(board ? {} : { gorunum: "pano" })}>{board ? "Listeye dön" : "Satış panosu"}</button>
        {isOwner && <button className="st-btn primary" onClick={() => setAdding(true)}>Yeni firma</button>}
        </div>
      </PageHead>
      <div className="st-tools">
        <input className="st-input" type="search" aria-label="Firma ara" placeholder="Firma, kişi, şehir veya telefon" value={query} onChange={(e) => setQuery(e.target.value)} />
        {!board && (
          <div className="st-seg" role="group" aria-label="Duruma göre süz">
            {FILTERS.map((f) => {
              const count = found.filter(f.match).length;
              if (firms.data && !count && f.key !== "hepsi" && f.key !== filter.key) return null;
              return (
                <button key={f.key} aria-pressed={f.key === filter.key} onClick={() => show({ durum: f.key === "hepsi" ? "" : f.key })}>
                  {f.label}
                  {firms.data && <b>{count}</b>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <section className="st-sheet">
        {firms.error && !firms.data ? (
          <LoadError message={firms.error} retry={firms.reload} />
        ) : !firms.data ? (
          <Skeleton rows={8} />
        ) : !firms.data.length ? (
          <Empty title="Henüz firma yok">İlk firmayı eklediğinizde lisansı, ödemeleri ve talepleri burada toplanır.</Empty>
        ) : board ? (
          <Board views={found} />
        ) : (
          <List views={found.filter(filter.match)} />
        )}
      </section>
      {adding && <NewFirmDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function List({ views }: { views: View[] }) {
  const { today } = useStudio();
  const router = useRouter();
  if (!views.length) return <Empty title="Eşleşen firma yok">Aramayı kısaltın ya da başka bir süzgeç seçin.</Empty>;

  return (
    <table className="st-table">
      <thead>
        <tr><th>Firma</th><th>Durum</th><th>Plan</th><th>Bitiş</th><th>Telefon</th><th className="r">Borç</th></tr>
      </thead>
      <tbody>
        {views.map(({ firm, status, open }) => {
          const href = `/studio/portfolio/${firm.id}`;
          const end = accessEnd(firm.meta);
          const debt = open.reduce((sum, e) => sum + e.remaining, 0);
          return (
            <tr
              key={firm.id}
              className="go"
              onClick={(e) => {
                if (!(e.target as HTMLElement).closest("a") && !window.getSelection()?.toString()) router.push(href);
              }}
            >
              <td>
                <Link className="st-strong" href={href}>{firm.fullName}</Link>
                <div className="st-sm st-mut">{[firm.meta.city, firm.meta.authorizedPerson].filter(Boolean).join(", ")}</div>
              </td>
              <td data-l="Durum"><FirmTag firm={firm} today={today} /></td>
              <td data-l="Plan">{firm.meta.plan || <span className="st-mut">Seçilmedi</span>}</td>
              <td data-l="Bitiş">
                {status === "LEAD" || !end ? (
                  <span className="st-mut">{status === "LEAD" ? stageLabel(leadStage(firm.meta)) : "Tarih yok"}</span>
                ) : (
                  <div>{formatDate(end)}<div className="st-sm st-mut">{relativeDay(today, end)}</div></div>
                )}
              </td>
              <td data-l="Telefon">{firm.phone}</td>
              <td data-l="Borç" className="r">
                {!debt ? <span className="st-mut">Yok</span> : (
                  <div>
                    <span className={`st-strong ${open[0].overdue ? "st-red" : ""}`}><Money amount={debt} /></span>
                    <div className={`st-sm ${open[0].overdue ? "st-red" : "st-mut"}`}>
                      {open[0].overdue ? `${-open[0].daysToDue} gün gecikti` : `Vade ${relativeDay(today, open[0].due)}`}
                    </div>
                  </div>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const BOARD_LIMIT = 12;

function Board({ views }: { views: View[] }) {
  const { today, isOwner, saveFirm, me } = useStudio();
  const [moving, setMoving] = useState("");

  async function move(firm: Firm, stage: LeadStatus) {
    setMoving(firm.id);
    try {
      await saveFirm(firm.id, (fresh) => ({
        meta: {
          leadStatus: stage,
          leadHistory: [
            { date: today, note: `Aşama: ${stageLabel(leadStage(fresh.meta))} yerine ${stageLabel(stage)}`, author: me?.fullName },
            ...fresh.meta.leadHistory,
          ],
        },
      }));
      toast.success(`${firm.fullName}: ${stageLabel(stage)}`);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setMoving("");
    }
  }

  return (
    <div className="st-board">
      {STAGES.map((stage) => {
        const cards = views.filter((v) => leadStage(v.firm.meta) === stage.key);
        return (
          <div key={stage.key}>
            <h3>{stage.label} <span className="st-mut">{cards.length}</span></h3>
            {!cards.length && <p className="st-sm st-mut">Firma yok</p>}
            {cards.slice(0, BOARD_LIMIT).map(({ firm }) => (
              <div className="st-card" key={firm.id}>
                <Link className="st-strong" href={`/studio/portfolio/${firm.id}?sekme=satis`}>{firm.fullName}</Link>
                <p className="st-sm st-mut">{firm.meta.nextActionDate ? `Sonraki görüşme ${formatDate(firm.meta.nextActionDate)}` : firm.meta.city || firm.phone}</p>
                {isOwner && (
                  <select
                    className="st-input mt-2"
                    style={{ height: 36, fontSize: 14 }}
                    aria-label={`${firm.fullName} satış aşaması`}
                    value={stage.key}
                    disabled={moving === firm.id}
                    onChange={(e) => move(firm, e.target.value as LeadStatus)}
                  >
                    {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                )}
              </div>
            ))}
            {cards.length > BOARD_LIMIT && <p className="st-sm st-mut">{cards.length - BOARD_LIMIT} firma daha var. Aramayla daraltın.</p>}
          </div>
        );
      })}
    </div>
  );
}
