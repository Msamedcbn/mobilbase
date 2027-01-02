import { addMonths, dateOnly, daysBetween } from "@/lib/studio-date";
import { openCharges } from "@/lib/studio-finance";
import { formatMoney } from "@/lib/studio-format";
import { accessEnd, firmStatus, isSubscriber, readTenantMeta, type FirmStatus, type TenantMeta, type Ticket } from "@/lib/studio-tenant";

export type Firm = { id: string; fullName: string; phone: string; email: string | null; meta: TenantMeta };

export function toFirm(row: { id: string; fullName: string; phone: string; email: string | null; notes: string | null }): Firm {
  return { id: row.id, fullName: row.fullName, phone: row.phone, email: row.email, meta: readTenantMeta(row.notes) };
}

const shortDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const dayMonth = (day: string) => shortDate.format(new Date(day));

/** Mağazanın yanıt beklediği gün sayısı. Yanıt verilmişse veya talep kapalıysa null. */
export function ticketWaitDays(ticket: Ticket, today: string): number | null {
  if (ticket.status === "RESOLVED") return null;
  let lastAnswer = -1;
  ticket.messages.forEach((m, i) => {
    if (m.sender === "Admin") lastAnswer = i;
  });
  const first = ticket.messages[lastAnswer + 1];
  if (!first && ticket.messages.length) return null;
  const since = dateOnly(first?.date) || dateOnly(ticket.createdAt);
  return since ? Math.max(0, daysBetween(since, today)) : 0;
}

export type Todo = {
  key: string;
  kind: "payment" | "ticket" | "licence" | "task" | "trial";
  tone: "red" | "amber" | "blue" | "ink";
  big: string;
  small: string;
  firmId: string;
  firmName: string;
  text: string;
  ticketId?: string;
};

const DAYS_BEFORE_REMINDER = { licence: 30, trial: 7 };

export function buildTodos(firms: Firm[], today: string): Todo[] {
  const found: Array<Todo & { order: number }> = [];

  for (const firm of firms) {
    const { meta } = firm;
    const base = { firmId: firm.id, firmName: firm.fullName };
    const status = firmStatus(meta, today);

    const overdue = openCharges(meta.billingLedger, today).filter((e) => e.overdue);
    if (overdue.length) {
      const late = -overdue[0].daysToDue;
      const amount = overdue.reduce((sum, e) => sum + e.remaining, 0);
      found.push({
        ...base,
        key: `${firm.id}-payment`,
        kind: "payment",
        tone: "red",
        big: `${late} gün`,
        small: "gecikti",
        text: `${formatMoney(amount)} ödeme bekleniyor`,
        order: -1000 - late,
      });
    }

    for (const ticket of meta.tickets) {
      const waiting = ticketWaitDays(ticket, today);
      if (waiting === null) continue;
      found.push({
        ...base,
        key: `${firm.id}-${ticket.id}`,
        kind: "ticket",
        tone: "blue",
        big: waiting === 0 ? "Bugün" : `${waiting} gün`,
        small: waiting === 0 ? "yazdı" : "yanıtsız",
        text: ticket.title,
        ticketId: ticket.id,
        order: -waiting,
      });
    }

    const end = accessEnd(meta);
    const left = end ? daysBetween(today, end) : null;
    const renewsItself = isSubscriber(meta) && !meta.polarCancelAtPeriodEnd;
    if (left !== null && status === "EXPIRED") {
      found.push({
        ...base,
        key: `${firm.id}-licence`,
        kind: "licence",
        tone: "red",
        big: `${-left} gün`,
        small: "önce bitti",
        text: meta.isTrial ? `Denemesi ${dayMonth(end)} günü bitti` : `Lisansı ${dayMonth(end)} günü bitti`,
        order: 0,
      });
    } else if (left !== null && status === "ENDING" && left <= DAYS_BEFORE_REMINDER.licence && !renewsItself) {
      found.push({
        ...base,
        key: `${firm.id}-licence`,
        kind: "licence",
        tone: "amber",
        big: left === 0 ? "Bugün" : `${left} gün`,
        small: left === 0 ? "bitiyor" : "kaldı",
        text: `Lisansı ${dayMonth(end)} günü bitiyor`,
        order: left,
      });
    } else if (left !== null && status === "TRIAL" && left <= DAYS_BEFORE_REMINDER.trial) {
      found.push({
        ...base,
        key: `${firm.id}-trial`,
        kind: "trial",
        tone: "ink",
        big: left === 0 ? "Bugün" : `${left} gün`,
        small: left === 0 ? "bitiyor" : "kaldı",
        text: `Denemesi ${dayMonth(end)} günü bitiyor`,
        order: left + 0.5,
      });
    }

    for (const task of meta.crmTasks) {
      const due = dateOnly(task.dueDate);
      if (task.status === "DONE" || !due || due > today) continue;
      const late = daysBetween(due, today);
      found.push({
        ...base,
        key: `${firm.id}-${task.id}`,
        kind: "task",
        tone: late ? "amber" : "ink",
        big: late ? `${late} gün` : "Bugün",
        small: late ? "geciken görev" : "yapılacak",
        text: task.title,
        order: 4.5 - late,
      });
    }
  }

  return found.sort((a, b) => a.order - b.order).map(({ order: _order, ...todo }) => todo);
}

export function monthPayments(firms: Firm[], today: string) {
  const month = today.slice(0, 7);
  let paid = 0;
  let upcoming = 0;
  let overdue = 0;
  for (const { meta } of firms) {
    for (const e of meta.billingLedger) {
      if (e.type === "COLLECTION" && e.date.slice(0, 7) === month) paid += e.amount;
    }
    for (const e of openCharges(meta.billingLedger, today)) {
      if (e.overdue) overdue += e.remaining;
      else if (e.due.slice(0, 7) === month) upcoming += e.remaining;
    }
  }
  return { paid, upcoming, overdue, total: paid + upcoming + overdue };
}

export type CalendarLane = { firm: Firm; status: FirmStatus; end: string; endPct: number; duePct: number | null };

const CALENDAR_MONTHS = 6;
const monthName = new Intl.DateTimeFormat("tr-TR", { month: "long", timeZone: "UTC" });

/** Bugünden başlayan altı ay. Süresi dolanlar yapılacaklarda durur, burada yer almaz. */
export function licenceCalendar(firms: Firm[], today: string): { lanes: CalendarLane[]; months: Array<{ label: string; pct: number }> } {
  const windowDays = daysBetween(today, addMonths(today, CALENDAR_MONTHS));
  const pct = (day: string) => Math.min(100, Math.max(0, (daysBetween(today, day) / windowDays) * 100));

  const lanes = firms
    .map((firm) => ({ firm, status: firmStatus(firm.meta, today), end: accessEnd(firm.meta) }))
    .filter((l) => l.end && l.end >= today && l.status !== "LEAD")
    .sort((a, b) => a.end.localeCompare(b.end))
    .map((l) => {
      const next = openCharges(l.firm.meta.billingLedger, today).find((e) => !e.overdue);
      return { ...l, endPct: pct(l.end), duePct: next && daysBetween(today, next.due) <= windowDays ? pct(next.due) : null };
    });

  const months = [{ label: "Bugün", pct: 0 }];
  for (let i = 1; i <= CALENDAR_MONTHS; i++) {
    const first = addMonths(`${today.slice(0, 7)}-01`, i);
    const at = pct(first);
    // Ay başı bugüne ya da sağ kenara çok yakınsa adı üst üste biner.
    if (at >= 8 && at <= 92) months.push({ label: monthName.format(new Date(first)), pct: at });
  }
  return { lanes, months };
}
