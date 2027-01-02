"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { useCollect } from "@/components/studio/firm-actions";
import { Empty, Field, Modal, Money } from "@/components/studio/ui";
import { addDays } from "@/lib/studio-date";
import { normalizeLedgerEntry, openCharges, type BillingLedgerEntry } from "@/lib/studio-finance";
import { formatDate } from "@/lib/studio-format";
import { LEDGER_CATEGORY_LABEL, renderInvoiceHtml } from "@/lib/studio-invoice";
import { ledgerPatch, newLedgerId } from "@/lib/studio-ledger";
import type { Firm } from "@/lib/studio-overview";

export function FirmFinance({ firm }: { firm: Firm }) {
  const { today, isOwner } = useStudio();
  const collect = useCollect();
  const [editing, setEditing] = useState<BillingLedgerEntry | "CHARGE" | "COLLECTION" | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const ledger = firm.meta.billingLedger;
  const open = openCharges(ledger, today);
  const rows = ledger.map((entry, order) => ({ entry, order })).sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.order - a.order);
  const shown = ledger.find((e) => e.id === detail);

  return (
    <>
      <div className="st-line stack" style={{ paddingTop: 0 }}>
        <h2>Ödenmemiş borçlar</h2>
        {isOwner && <button className="st-btn" onClick={() => setEditing("CHARGE")}>Borç yaz</button>}
        {isOwner && <button className="st-btn" onClick={() => setEditing("COLLECTION")}>Tahsilat gir</button>}
      </div>
      {!open.length && <p className="st-mut mt-2">Ödenmemiş borç yok.</p>}
      {open.map((c) => (
        <div className="st-line stack" key={c.id}>
          <div>
            <p className="st-strong">{c.description || "Açıklamasız borç"}</p>
            <p className={`st-sm ${c.overdue ? "st-red" : "st-mut"}`}>
              {c.overdue ? `${-c.daysToDue} gün gecikti` : `Vade ${formatDate(c.due)}`}
              {c.remaining < c.amount && <span className="st-mut">, kalan tutar</span>}
            </p>
          </div>
          <span className="st-strong"><Money amount={c.remaining} /></span>
          {isOwner && <button className="st-btn" onClick={() => collect(firm.id, firm.fullName, c)}>Ödendi yap</button>}
        </div>
      ))}

      <h2 className="st-gap mb-3">Bütün kayıtlar</h2>
      {!rows.length ? (
        <Empty title="Kayıt yok">Borç yazdığınızda veya tahsilat girdiğinizde burada listelenir.</Empty>
      ) : (
        <table className="st-table">
          <thead><tr><th>Açıklama</th><th>Tarih</th><th className="r">Borç</th><th className="r">Tahsilat</th><th><span className="sr-only">İşlem</span></th></tr></thead>
          <tbody>
            {rows.map(({ entry }) => (
              <tr key={entry.id}>
                <td>
                  {entry.description || "Açıklamasız"}
                  <div className="st-sm st-mut">{LEDGER_CATEGORY_LABEL[entry.category] ?? entry.category}</div>
                </td>
                <td data-l="Tarih">{formatDate(entry.date)}</td>
                <td data-l={entry.type === "CHARGE" ? "Borç" : undefined} className="r">{entry.type === "CHARGE" && <Money amount={entry.amount} />}</td>
                <td data-l={entry.type === "COLLECTION" ? "Tahsilat" : undefined} className="r">{entry.type === "COLLECTION" && <Money amount={entry.amount} />}</td>
                <td className="r"><button className="st-btn plain" aria-label={`${entry.description || "Kayıt"} ayrıntısı`} onClick={() => setDetail(entry.id)}>Aç</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {shown && !editing && <EntryDialog firm={firm} entry={shown} onEdit={() => setEditing(shown)} onClose={() => setDetail(null)} />}
      {editing && (
        <EntryForm
          firm={firm}
          entry={typeof editing === "string" ? null : editing}
          type={typeof editing === "string" ? editing : editing.type}
          onClose={() => { setEditing(null); setDetail(null); }}
        />
      )}
    </>
  );
}

function EntryDialog({ firm, entry, onEdit, onClose }: { firm: Firm; entry: BillingLedgerEntry; onEdit: () => void; onClose: () => void }) {
  const { isOwner, ask, saveFirm } = useStudio();
  const [busy, setBusy] = useState(false);
  // Ödeme sağlayıcısından gelen tahsilat elle değiştirilmez.
  const editable = isOwner && !entry.id.startsWith("polar-pay-");

  function print() {
    const view = window.open("", "_blank");
    if (!view) return toast.error("Tarayıcı yeni pencereyi engelledi. Açılır pencerelere izin verin.");
    view.document.write(renderInvoiceHtml(entry, { ...firm, ...firm.meta }).html);
    view.document.close();
    view.focus();
    view.print();
  }

  async function email() {
    setBusy(true);
    try {
      const { message } = await api<{ message: string }>(`/api/studio/customers/${firm.id}/invoice-email`, "POST", { entryId: entry.id });
      toast.success(message);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    onClose();
    ask({
      title: "Kayıt silinsin mi?",
      body: <p className="st-mut">{entry.description || "Açıklamasız"}, <Money amount={entry.amount} />. Firmanın bakiyesi değişir. Silme işlemi geçmişte görünür.</p>,
      confirm: "Kaydı sil",
      danger: true,
      run: async () => {
        await saveFirm(firm.id, (fresh) => ({
          meta: { billingLedger: ledgerPatch(fresh.meta.billingLedger, fresh.meta.billingLedger.filter((e) => e.id !== entry.id)) },
        }));
        return "Kayıt silindi";
      },
    });
  }

  return (
    <Modal title={entry.type === "CHARGE" ? "Borç kaydı" : "Tahsilat kaydı"} onClose={onClose} busy={busy}>
      <p className="st-big"><Money amount={entry.amount} /></p>
      <dl className="st-kv mt-5">
        <div><dt>Açıklama</dt><dd>{entry.description || "Yok"}</dd></div>
        <div><dt>Tarih</dt><dd>{formatDate(entry.date)}</dd></div>
        {entry.type === "CHARGE" && <div><dt>Son ödeme</dt><dd>{formatDate(entry.dueDate)}</dd></div>}
        {entry.referenceNo && <div><dt>Kayıt no</dt><dd>{entry.referenceNo}</dd></div>}
      </dl>
      <div className="st-acts" style={{ justifyContent: "flex-start" }}>
        <button className="st-btn" onClick={print}>Yazdır</button>
        {isOwner && <button className="st-btn" onClick={email} disabled={busy || !firm.email}>{busy ? "Gönderiliyor" : "E-posta gönder"}</button>}
        {editable && <button className="st-btn" onClick={onEdit}>Düzenle</button>}
        {editable && <button className="st-btn plain warn" onClick={remove}>Sil</button>}
      </div>
      <div className="st-acts"><button className="st-btn" onClick={onClose} disabled={busy}>Kapat</button></div>
    </Modal>
  );
}

function EntryForm({ firm, entry, type, onClose }: { firm: Firm; entry: BillingLedgerEntry | null; type: "CHARGE" | "COLLECTION"; onClose: () => void }) {
  const { saveFirm, today, me } = useStudio();
  const [form, setForm] = useState({
    description: entry?.description ?? "",
    amount: entry ? String(entry.amount) : "",
    category: entry?.category ?? "LICENSE",
    date: entry?.date.slice(0, 10) ?? today,
    dueDate: entry?.dueDate?.slice(0, 10) ?? addDays(today, 7),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isCharge = type === "CHARGE";
  const title = entry ? "Kaydı düzenle" : isCharge ? "Borç yaz" : "Tahsilat gir";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!(amount > 0)) return setError("Tutar sıfırdan büyük olmalı.");
    setBusy(true);
    setError("");
    const fields = { ...form, category: form.category as BillingLedgerEntry["category"], amount, dueDate: isCharge ? form.dueDate : undefined };
    try {
      await saveFirm(firm.id, (fresh) => {
        const before = fresh.meta.billingLedger;
        const after = entry
          ? before.map((e) => (e.id === entry.id ? { ...e, ...fields } : e))
          : [...before, normalizeLedgerEntry({ ...fields, id: newLedgerId(), type, sourceModule: "BILLING", createdBy: me?.fullName })];
        return { meta: { billingLedger: ledgerPatch(before, after) } };
      });
      toast.success("Kayıt tamam");
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        {!entry && !isCharge && <p className="st-mut mb-4">Tahsilat vadesi en eski borçtan başlayarak düşülür.</p>}
        <div className="st-form">
          <Field label="Açıklama" wide><input className="st-input" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Tutar (TL)"><input className="st-input" type="number" min={0} step="any" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Tür">
            <select className="st-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as BillingLedgerEntry["category"] })}>
              {Object.entries(LEDGER_CATEGORY_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          <Field label="Tarih"><input className="st-input" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          {isCharge && <Field label="Son ödeme"><input className="st-input" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>}
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Kaydediliyor" : "Kaydet"}</button>
        </div>
      </form>
    </Modal>
  );
}
