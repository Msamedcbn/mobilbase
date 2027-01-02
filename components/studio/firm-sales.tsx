"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "@/components/studio/client";
import { useStudio, useUnsaved } from "@/components/studio/context";
import { useTeamNames } from "@/components/studio/tickets";
import { Field } from "@/components/studio/ui";
import { inferSuggestions, type CrmTask, type LeadStatus } from "@/lib/studio-crm";
import { formatDate, relativeDay } from "@/lib/studio-format";
import { ticketWaitDays, type Firm } from "@/lib/studio-overview";
import { leadStage, STAGES, stageLabel } from "@/lib/studio-tenant";

const TASK_TYPES: Record<string, string> = {
  CALL: "Arama",
  DEMO: "Tanıtım",
  FOLLOW_UP: "Takip",
  OFFER_REVIEW: "Teklif görüşmesi",
  RENEWAL_TOUCH: "Yenileme görüşmesi",
};

export function FirmSales({ firm }: { firm: Firm }) {
  return (
    <>
      <Stage firm={firm} />
      <div className="st-two st-gap">
        <Tasks firm={firm} />
        <Notes firm={firm} />
      </div>
    </>
  );
}

function Stage({ firm }: { firm: Firm }) {
  const { isOwner, saveFirm, today, me } = useStudio();
  const names = useTeamNames();
  const { meta } = firm;
  const stored = {
    leadStatus: leadStage(meta) as string,
    ownerUserId: meta.ownerUserId,
    nextActionDate: meta.nextActionDate,
    expectedDealAmount: meta.expectedDealAmount ? String(meta.expectedDealAmount) : "",
    lostReason: meta.lostReason,
    wonSource: meta.wonSource,
  };
  const [edits, setEdits] = useState<Partial<typeof stored>>({});
  const form = { ...stored, ...edits };
  const [busy, setBusy] = useState(false);
  const changed = (Object.keys(stored) as Array<keyof typeof stored>).filter((k) => form[k] !== stored[k]);
  useUnsaved("satis", changed.length > 0);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdits({ ...edits, [key]: e.target.value });
  const owners = form.ownerUserId && !names.includes(form.ownerUserId) ? [form.ownerUserId, ...names] : names;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveFirm(firm.id, (fresh) => ({
        meta: {
          ...Object.fromEntries(changed.map((k) => [k, k === "expectedDealAmount" ? Number(form[k]) || 0 : form[k]])),
          ...(changed.includes("leadStatus")
            ? { leadHistory: [{ date: today, note: `Aşama: ${stageLabel(stored.leadStatus)} yerine ${stageLabel(form.leadStatus)}`, author: me?.fullName }, ...fresh.meta.leadHistory] }
            : {}),
        },
      }));
      setEdits({});
      toast.success("Satış bilgileri kaydedildi");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <h2>Satış durumu</h2>
      <fieldset className="st-form mt-3" disabled={!isOwner || busy}>
        <Field label="Aşama">
          <select className="st-input" value={form.leadStatus} onChange={set("leadStatus")}>
            {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Sorumlu">
          <select className="st-input" value={form.ownerUserId} onChange={set("ownerUserId")}>
            <option value="">Atanmadı</option>
            {owners.map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="Sonraki görüşme"><input className="st-input" type="date" value={form.nextActionDate} onChange={set("nextActionDate")} /></Field>
        <Field label="Beklenen tutar (TL)"><input className="st-input" type="number" min={0} step="any" value={form.expectedDealAmount} onChange={set("expectedDealAmount")} /></Field>
        {form.leadStatus === "LOST" && <Field label="Neden kaybedildi" wide><input className="st-input" value={form.lostReason} onChange={set("lostReason")} /></Field>}
        {form.leadStatus === "WON" && <Field label="Nereden geldi" hint="Tavsiye, reklam, fuar gibi." wide><input className="st-input" value={form.wonSource} onChange={set("wonSource")} /></Field>}
      </fieldset>
      {changed.length > 0 && (
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={() => setEdits({})} disabled={busy}>Geri al</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Kaydediliyor" : "Kaydet"}</button>
        </div>
      )}
    </form>
  );
}

function Tasks({ firm }: { firm: Firm }) {
  const { isOwner, today, firms } = useStudio();
  const [form, setForm] = useState({ type: "CALL", title: "", dueDate: today });
  const [busy, setBusy] = useState(false);
  const { meta } = firm;
  const open = meta.crmTasks.filter((t) => t.status !== "DONE").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = meta.crmTasks.filter((t) => t.status === "DONE").length;
  const suggestions = inferSuggestions({
    tenantId: firm.id,
    tenantName: firm.fullName,
    leadStatus: leadStage(meta) as LeadStatus,
    leadHistory: meta.leadHistory,
    openTicketCount: meta.tickets.filter((t) => ticketWaitDays(t, today) !== null).length,
    ownerUserId: meta.ownerUserId,
    expectedDealAmount: meta.expectedDealAmount,
    nextActionDate: meta.nextActionDate,
  }).filter((s) => !open.some((t) => t.title === s.suggestedTask.title));

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await action();
      await firms.reload();
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const added = await run(
      () => api("/api/studio/crm/tasks", "POST", { tenantId: firm.id, ...form, title: form.title.trim(), ownerUserId: meta.ownerUserId, status: "OPEN" }),
      "Görev eklendi",
    );
    if (added) setForm({ ...form, title: "" });
  }
  const finish = (task: CrmTask) => run(() => api(`/api/studio/crm/tasks/${task.id}`, "PATCH", { tenantId: firm.id, status: "DONE" }), "Görev tamamlandı");

  return (
    <div>
      <h2>Görevler</h2>
      {!open.length && <p className="st-mut mt-2">Açık görev yok{done > 0 && `, ${done} görev tamamlandı`}.</p>}
      {open.map((t) => (
        <div className="st-line" key={t.id}>
          <div>
            <p>{t.title}</p>
            <p className={`st-sm ${t.dueDate < today ? "st-red" : "st-mut"}`}>{TASK_TYPES[t.type]}, {relativeDay(today, t.dueDate)}</p>
          </div>
          {isOwner && <button className="st-btn" disabled={busy} onClick={() => finish(t)}>Tamamla</button>}
        </div>
      ))}
      {isOwner && suggestions.map((s) => (
        <div className="st-note blue mt-3" style={{ marginBottom: 0 }} key={s.id}>
          <p>{s.reason}</p>
          <button className="st-btn" disabled={busy} onClick={() => run(() => api("/api/studio/crm/suggestions/apply", "POST", { tenantId: firm.id, suggestionType: s.type }), "Görev eklendi")}>Göreve çevir</button>
        </div>
      ))}
      {isOwner && (
        <form onSubmit={add} className="st-form mt-5">
          <Field label="Yeni görev" wide><input className="st-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Tür">
            <select className="st-input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(TASK_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          <Field label="Gün"><input className="st-input" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <div className="wide"><button className="st-btn" disabled={busy}>Görev ekle</button></div>
        </form>
      )}
    </div>
  );
}

function Notes({ firm }: { firm: Firm }) {
  const { isOwner, saveFirm, today, me } = useStudio();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveFirm(firm.id, (fresh) => ({ meta: { leadHistory: [{ date: today, note: note.trim(), author: me?.fullName }, ...fresh.meta.leadHistory] } }));
      setNote("");
      toast.success("Not eklendi");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2>Görüşme notları</h2>
      {isOwner && (
        <form onSubmit={add} className="mt-3">
          <Field label="Yeni not"><textarea className="st-input" required value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <button className="st-btn mt-3" disabled={busy || !note.trim()}>Not ekle</button>
        </form>
      )}
      <div className="mt-3">
        {!firm.meta.leadHistory.length && <p className="st-mut">Henüz not yok.</p>}
        {firm.meta.leadHistory.map((h, i) => (
          <div className="st-line" key={i}>
            <div>
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{h.note}</p>
              <p className="st-sm st-mut">{[formatDate(h.date), h.author].filter(Boolean).join(", ")}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
