"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { errorText, useApi } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { Field, Modal } from "@/components/studio/ui";
import { formatDate } from "@/lib/studio-format";
import { ticketWaitDays, type Firm } from "@/lib/studio-overview";
import type { Ticket, TicketStatus } from "@/lib/studio-tenant";

export const TICKET_STATUS: Record<TicketStatus, string> = { OPEN: "Açık", IN_PROGRESS: "İşlemde", RESOLVED: "Çözüldü" };
const CATEGORY: Record<string, string> = { BUG: "Hata", FEATURE: "İstek", BILLING: "Ödeme", OTHER: "Diğer" };

const READY_REPLIES = [
  {
    title: "E-fatura başvurusu",
    body: "Merhaba, e-faturaya geçmek için önce Gelir İdaresi Başkanlığı'ndan mali mühür almanız gerekiyor. Mali mühür elinize ulaştığında buradan yazın, kurulumu birlikte yapalım.",
  },
  {
    title: "Şube hakkı doldu",
    body: "Merhaba, paketinizdeki şube hakkı dolmuş görünüyor. Yeni şube eklemek isterseniz kaç şube gerektiğini yazın, size fiyatını iletelim.",
  },
  {
    title: "SMS paketi açıldı",
    body: "Merhaba, satın aldığınız SMS paketi hesabınıza tanımlandı. Kullanmaya hemen başlayabilirsiniz.",
  },
];

/** Talebi atanabilecek kişiler: platform sahibi ve açık Studio ekip üyeleri. */
export function useTeamNames(): string[] {
  const { isOwner, me } = useStudio();
  const team = useApi<{ members: Array<{ fullName: string; isActive: boolean }> }>(isOwner ? "/api/studio/team" : null);
  return [...new Set([me?.fullName, ...(team.data?.members ?? []).filter((m) => m.isActive).map((m) => m.fullName)].filter(Boolean) as string[])];
}

export function waitText(ticket: Ticket, today: string): string {
  const days = ticketWaitDays(ticket, today);
  if (days === null) return ticket.status === "RESOLVED" ? "Çözüldü" : "Yanıtlandı";
  return days === 0 ? "Bugün yazdı" : `${days} gündür yanıtsız`;
}

export function TicketTag({ ticket, today }: { ticket: Ticket; today: string }) {
  const waiting = ticketWaitDays(ticket, today) !== null;
  const tone = ticket.status === "RESOLVED" ? "green" : waiting ? "amber" : "blue";
  return <span className={`st-tag ${tone}`}>{waiting ? "Yanıt bekliyor" : TICKET_STATUS[ticket.status]}</span>;
}

export function TicketThread({ firm, ticket, linkFirm }: { firm: Firm; ticket: Ticket; linkFirm?: boolean }) {
  const { isOwner, saveFirm, today } = useStudio();
  const names = useTeamNames();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(change: Partial<Ticket>, message: string) {
    setBusy(true);
    try {
      await saveFirm(firm.id, () => ({ meta: { tickets: [{ id: ticket.id, ...change }] } }));
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const sent = await update(
      { status: "IN_PROGRESS", messages: [{ sender: "Admin", body: reply.trim(), date: today }] },
      "Yanıt gönderildi",
    );
    if (sent) setReply("");
  }

  const assignees = ticket.assignee && !names.includes(ticket.assignee) ? [ticket.assignee, ...names] : names;

  return (
    <div>
      <div className="st-line stack" style={{ alignItems: "flex-start", paddingTop: 0 }}>
        <div>
          <h2>{ticket.title}</h2>
          <p className="st-mut">
            {linkFirm && <><Link className="st-link" href={`/studio/portfolio/${firm.id}?sekme=destek`}>{firm.fullName}</Link>, </>}
            {CATEGORY[ticket.category] ?? ticket.category}, {formatDate(ticket.createdAt)}
          </p>
        </div>
        <TicketTag ticket={ticket} today={today} />
      </div>

      <div className="mt-3">
        {ticket.messages.map((m, i) => (
          <div key={i} className={`st-msg ${m.sender === "Admin" ? "mine" : ""}`}>
            {m.body}
            <small>{m.sender === "Admin" ? "Studio" : firm.fullName}, {formatDate(m.date)}</small>
          </div>
        ))}
      </div>

      {isOwner ? (
        <form onSubmit={send} className="mt-5">
          <div className="st-form">
            <Field label="Sorumlu">
              <select className="st-input" value={ticket.assignee} disabled={busy} onChange={(e) => update({ assignee: e.target.value }, "Sorumlu değişti")}>
                <option value="">Atanmadı</option>
                {assignees.map((n) => <option key={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="Hazır yanıt">
              <select className="st-input" value="" disabled={busy} onChange={(e) => setReply(READY_REPLIES[Number(e.target.value)].body)}>
                <option value="" disabled>Seçin</option>
                {READY_REPLIES.map((r, i) => <option key={r.title} value={i}>{r.title}</option>)}
              </select>
            </Field>
            <Field label="Yanıtınız" wide>
              <textarea className="st-input" value={reply} onChange={(e) => setReply(e.target.value)} />
            </Field>
          </div>
          <div className="st-acts" style={{ marginTop: 14 }}>
            {ticket.status === "RESOLVED" ? (
              <button type="button" className="st-btn" disabled={busy} onClick={() => update({ status: "IN_PROGRESS" }, "Talep yeniden açıldı")}>Yeniden aç</button>
            ) : (
              <button type="button" className="st-btn" disabled={busy} onClick={() => update({ status: "RESOLVED" }, "Talep kapatıldı")}>Çözüldü, kapat</button>
            )}
            <button className="st-btn primary" disabled={busy || !reply.trim()}>{busy ? "Kaydediliyor" : "Gönder"}</button>
          </div>
        </form>
      ) : (
        <p className="st-mut mt-4">{ticket.assignee ? `Sorumlu: ${ticket.assignee}` : "Sorumlu atanmadı"}</p>
      )}
    </div>
  );
}

/** Telefonla veya WhatsApp'tan gelen isteği firma adına kaydeder. */
export function NewTicketDialog({ firm, onClose }: { firm: Firm; onClose: () => void }) {
  const { saveFirm, today } = useStudio();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("OTHER");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveFirm(firm.id, () => ({
        meta: {
          tickets: [{ id: `t-${Date.now()}`, title: title.trim(), category, status: "OPEN", assignee: "", createdAt: today, messages: [{ sender: "Tenant", body: body.trim(), date: today }] }],
        },
      }));
      toast.success("Talep açıldı");
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title={`${firm.fullName} adına talep aç`} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <div className="st-grid">
          <Field label="Konu"><input className="st-input" required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Tür">
            <select className="st-input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(CATEGORY).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          <Field label="Firmanın anlattığı" hint="Firma bu metni kendi panelinde görür.">
            <textarea className="st-input" required value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Kaydediliyor" : "Talebi aç"}</button>
        </div>
      </form>
    </Modal>
  );
}
