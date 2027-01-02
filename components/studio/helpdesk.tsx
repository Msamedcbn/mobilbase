"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useStudio } from "@/components/studio/context";
import { TicketThread, waitText } from "@/components/studio/tickets";
import { Empty, LoadError, PageHead, Skeleton } from "@/components/studio/ui";
import { ticketWaitDays, type Firm } from "@/lib/studio-overview";
import type { Ticket } from "@/lib/studio-tenant";

type Item = { firm: Firm; ticket: Ticket; waiting: number | null };
const FILTERS: Array<{ key: string; label: string; match: (i: Item) => boolean }> = [
  { key: "acik", label: "Açık", match: (i) => i.ticket.status !== "RESOLVED" },
  { key: "bekleyen", label: "Yanıt bekleyen", match: (i) => i.waiting !== null },
  { key: "cozulen", label: "Çözülen", match: (i) => i.ticket.status === "RESOLVED" },
];

export function Helpdesk() {
  const { firms, today } = useStudio();
  const router = useRouter();
  const params = useSearchParams();
  const [filterKey, setFilterKey] = useState("acik");

  const items: Item[] = (firms.data ?? [])
    .flatMap((firm) => firm.meta.tickets.map((ticket) => ({ firm, ticket, waiting: ticketWaitDays(ticket, today) })))
    .sort((a, b) => (b.waiting ?? -1) - (a.waiting ?? -1) || b.ticket.createdAt.localeCompare(a.ticket.createdAt));
  const filter = FILTERS.find((f) => f.key === filterKey)!;
  const shown = items.filter(filter.match);
  const asked = items.find((i) => i.ticket.id === params.get("talep") && i.firm.id === params.get("firma"));
  const current = asked ?? shown[0];

  const open = (item?: Item) =>
    router.replace(item ? `/studio/helpdesk?firma=${item.firm.id}&talep=${encodeURIComponent(item.ticket.id)}` : "/studio/helpdesk", { scroll: false });

  return (
    <>
      <PageHead title="Destek" />
      {firms.error && !firms.data ? (
        <section className="st-sheet"><LoadError message={firms.error} retry={firms.reload} /></section>
      ) : !firms.data ? (
        <section className="st-sheet"><Skeleton /></section>
      ) : !items.length ? (
        <section className="st-sheet"><Empty title="Hiç destek talebi yok">Bir firma kendi panelinden talep açtığında burada görünür.</Empty></section>
      ) : (
        <>
          <div className="st-tools">
            <div className="st-seg" role="group" aria-label="Duruma göre süz">
              {FILTERS.map((f) => (
                <button key={f.key} aria-pressed={f.key === filterKey} onClick={() => { setFilterKey(f.key); open(); }}>
                  {f.label}<b>{items.filter(f.match).length}</b>
                </button>
              ))}
            </div>
          </div>
          <div className={`st-grid st-desk ${asked ? "open" : ""}`}>
            <section className="st-sheet" style={{ padding: 12 }}>
              {!shown.length && <Empty title="Burada talep yok" />}
              {shown.map((item) => (
                <button
                  key={`${item.firm.id}-${item.ticket.id}`}
                  className="st-ticket"
                  aria-current={current === item ? "true" : undefined}
                  onClick={() => open(item)}
                >
                  <span className="st-strong">{item.ticket.title}</span>
                  <span className="st-sm st-mut block">{item.firm.fullName}</span>
                  <span className={`st-sm block ${item.waiting ? "st-amb" : "st-mut"}`}>{waitText(item.ticket, today)}</span>
                </button>
              ))}
            </section>
            {current && (
              <section className="st-sheet">
                <button className="st-back phone" onClick={() => open()}>Taleplere dön</button>
                <TicketThread key={`${current.firm.id}-${current.ticket.id}`} firm={current.firm} ticket={current.ticket} linkFirm />
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}
