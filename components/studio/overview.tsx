"use client";

import Link from "next/link";
import { useState } from "react";
import { useStudio } from "@/components/studio/context";
import { ExtendDialog, NewFirmDialog } from "@/components/studio/firm-actions";
import { Empty, LoadError, PageHead, Skeleton } from "@/components/studio/ui";
import { formatDate, formatMoney } from "@/lib/studio-format";
import { buildTodos, licenceCalendar, monthPayments, type CalendarLane, type Firm, type Todo } from "@/lib/studio-overview";
import { monthlyRevenue } from "@/lib/studio-tenant";

const TODO_LIMIT = 6;
const LANE_LIMIT = 10;
const longDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("tr-TR", { month: "long", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });

export function Overview() {
  const { firms, today, isOwner } = useStudio();
  const [adding, setAdding] = useState(false);

  const todos = firms.data ? buildTodos(firms.data, today) : null;
  const waiting = todos ? new Set(todos.map((t) => t.firmId)).size : 0;
  const title = !todos ? "Genel Bakış" : waiting ? `Bugün ${waiting} firma sizi bekliyor` : "Bugün bekleyen iş yok";

  return (
    <>
      <PageHead title={title} sub={longDate.format(new Date(today))}>
        {isOwner && <button className="st-btn primary" onClick={() => setAdding(true)}>Yeni firma</button>}
      </PageHead>
      {firms.error && !firms.data ? (
        <section className="st-sheet"><LoadError message={firms.error} retry={firms.reload} /></section>
      ) : !firms.data || !todos ? (
        <section className="st-sheet"><Skeleton rows={7} /></section>
      ) : (
        <>
          <div className="st-grid st-grid-over">
            <TodoList todos={todos} firms={firms.data} />
            <MonthPanel firms={firms.data} />
          </div>
          <Calendar firms={firms.data} />
        </>
      )}
      {adding && <NewFirmDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function todoLink(todo: Todo): { href: string; label: string } {
  const firm = `/studio/portfolio/${todo.firmId}`;
  if (todo.kind === "payment") return { href: `${firm}?sekme=finans`, label: "Ödemeyi gör" };
  if (todo.kind === "ticket") return { href: `/studio/helpdesk?firma=${todo.firmId}&talep=${todo.ticketId}`, label: "Yanıtla" };
  if (todo.kind === "task") return { href: `${firm}?sekme=satis`, label: "Görevi aç" };
  return { href: firm, label: "Firmayı aç" };
}

function TodoList({ todos, firms }: { todos: Todo[]; firms: Firm[] }) {
  const { isOwner, pricing } = useStudio();
  const [all, setAll] = useState(false);
  const [extending, setExtending] = useState<Firm | null>(null);
  const shown = all ? todos : todos.slice(0, TODO_LIMIT);

  return (
    <section className="st-sheet">
      <h2>Yapılacaklar</h2>
      {!todos.length && (
        <Empty title="Hepsi tamam">Geciken ödeme, yanıt bekleyen talep veya bitmek üzere olan lisans yok.</Empty>
      )}
      {shown.map((todo) => {
        const link = todoLink(todo);
        return (
          <div className="st-todo" key={todo.key}>
            <p className={`st-big ${todo.tone === "ink" ? "" : `st-${todo.tone === "amber" ? "amb" : todo.tone}`}`}>
              {todo.big}
              <small>{todo.small}</small>
            </p>
            <div className="min-w-0">
              <p className="st-strong">{todo.firmName}</p>
              <p className="st-mut">{todo.text}</p>
            </div>
            {todo.kind === "licence" && isOwner && pricing.data ? (
              <button className="st-btn" onClick={() => setExtending(firms.find((f) => f.id === todo.firmId) ?? null)}>1 yıl uzat</button>
            ) : (
              <Link className="st-btn" href={link.href}>{link.label}</Link>
            )}
          </div>
        );
      })}
      {todos.length > TODO_LIMIT && (
        <button className="st-btn plain mt-3" onClick={() => setAll(!all)}>
          {all ? "Daha az göster" : `${todos.length - TODO_LIMIT} iş daha göster`}
        </button>
      )}
      {extending && <ExtendDialog firm={extending} onClose={() => setExtending(null)} />}
    </section>
  );
}

function MonthPanel({ firms }: { firms: Firm[] }) {
  const { today, pricing } = useStudio();
  const pay = monthPayments(firms, today);
  const parts = [
    { label: "Ödendi", amount: pay.paid, color: "#f4f7fe" },
    { label: "Vadesi gelmedi", amount: pay.upcoming, color: "#8fb0f5" },
    { label: "Gecikti", amount: pay.overdue, color: "#ffc557" },
  ];
  const revenue = pricing.data ? firms.reduce((sum, f) => sum + monthlyRevenue(f.meta, pricing.data!, today), 0) : null;
  const month = monthName.format(new Date(today));

  return (
    <section className="st-money">
      <h2>{month} ödemeleri</h2>
      <p className="sum">{pay.total.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} <small>TL</small></p>
      <p>{revenue === null ? (pricing.error ? "Aylık gelir hesaplanamadı" : "Aylık gelir hesaplanıyor") : `Aylık gelir ${formatMoney(Math.round(revenue))}`}</p>
      <div className="st-split" role="img" aria-label={parts.map((p) => `${p.label} ${formatMoney(p.amount)}`).join(", ")}>
        {pay.total > 0
          ? parts.filter((p) => p.amount > 0).map((p) => <i key={p.label} style={{ flex: p.amount, background: p.color }} />)
          : <i style={{ flex: 1, background: "#3f70df" }} />}
      </div>
      <div className="st-legend">
        {parts.map((p) => (
          <div key={p.label}><i style={{ background: p.color }} />{p.label}<b>{formatMoney(p.amount)}</b></div>
        ))}
      </div>
    </section>
  );
}

const BAR: Record<string, string> = { ACTIVE: "active", ENDING: "ending", TRIAL: "trial", FROZEN: "frozen" };

function Calendar({ firms }: { firms: Firm[] }) {
  const { today } = useStudio();
  const [all, setAll] = useState(false);
  const { lanes, months } = licenceCalendar(firms, today);
  const shown = all ? lanes : lanes.slice(0, LANE_LIMIT);

  return (
    <section className="st-sheet">
      <div className="st-cal-head">
        <h2>Lisans takvimi</h2>
        {lanes.length > 0 && (
          <div className="st-key">
            <span><i className="active" />Aktif</span>
            <span><i className="ending" />30 gün içinde bitiyor</span>
            <span><i className="trial" />Deneme</span>
            <span><i className="frozen" />Dondurulmuş</span>
            <span><i style={{ width: 3, height: 16, background: "var(--red)" }} />Ödeme vadesi</span>
          </div>
        )}
      </div>
      {!lanes.length ? (
        <Empty title="Süren lisans yok">Yeni firma eklediğinizde bitiş tarihi burada görünür.</Empty>
      ) : (
        <div className="st-cal">
          <div className="st-rules">{months.map((m) => <i key={m.label} style={{ left: `${m.pct}%` }} />)}</div>
          <div className="st-axis" aria-hidden="true">
            <span />
            <div className="st-months">{months.map((m) => <span key={m.label} style={{ left: `${m.pct}%` }}>{m.label}</span>)}</div>
          </div>
          {shown.map((lane, i) => <Lane key={lane.firm.id} lane={lane} index={i} today={today} />)}
        </div>
      )}
      {lanes.length > LANE_LIMIT && (
        <button className="st-btn plain mt-3" onClick={() => setAll(!all)}>
          {all ? "Daha az göster" : `${lanes.length - LANE_LIMIT} firma daha göster`}
        </button>
      )}
    </section>
  );
}

function Lane({ lane, index, today }: { lane: CalendarLane; index: number; today: string }) {
  const inside = lane.endPct > 72;
  const sameYear = lane.end.slice(0, 4) === today.slice(0, 4);
  return (
    <Link className="st-lane" href={`/studio/portfolio/${lane.firm.id}`} aria-label={`${lane.firm.fullName}, bitiş ${formatDate(lane.end)}`}>
      <span className="st-ell st-strong">{lane.firm.fullName}</span>
      <span className="st-track">
        <i className={`st-bar ${BAR[lane.status] ?? "active"}`} style={{ width: `${lane.endPct}%`, animationDelay: `${index * 35}ms` }} />
        {lane.duePct !== null && <i className="st-due" style={{ left: `${lane.duePct}%` }} />}
        <span className={`st-end ${inside ? "in" : ""}`} style={inside ? { right: `${100 - lane.endPct}%` } : { left: `${lane.endPct}%` }}>
          {sameYear ? shortDate.format(new Date(lane.end)) : formatDate(lane.end)}
        </span>
      </span>
    </Link>
  );
}
