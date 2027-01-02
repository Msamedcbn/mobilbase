"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, errorText, useApi } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { Empty, Field, LoadError, Modal, PageHead, Skeleton } from "@/components/studio/ui";
import { formatDateTime, formatMoney } from "@/lib/studio-format";

type Campaign = {
  id: string; title: string; subtitle: string; badge: string; ctaText: string; ctaHref: string;
  placement: "banner" | "modal"; isActive: boolean; startsAt: string | null; endsAt: string | null;
};
type Code = {
  id: string; code: string; ownerName: string; discountType: "percent" | "fixed"; discountValue: number;
  usageLimit: number | null; usageCount: number; isActive: boolean; notes: string;
};

const PLACEMENT = { banner: "Üst şerit", modal: "Açılır pencere" };
const discountText = (c: Code) => (c.discountType === "percent" ? `%${c.discountValue} indirim` : `${formatMoney(c.discountValue)} indirim`);

function campaignState(c: Campaign): { text: string; tone: string } {
  const now = Date.now();
  if (!c.isActive) return { text: "Kapalı", tone: "" };
  if (c.startsAt && Date.parse(c.startsAt) > now) return { text: "Başlamadı", tone: "blue" };
  if (c.endsAt && Date.parse(c.endsAt) < now) return { text: "Süresi doldu", tone: "red" };
  return { text: "Yayında", tone: "green" };
}

export function Marketing() {
  const { isOwner, me } = useStudio();
  const campaigns = useApi<{ campaigns: Campaign[] }>(isOwner ? "/api/studio/campaigns" : null);
  const codes = useApi<{ codes: Code[] }>(isOwner ? "/api/studio/referral-codes" : null);
  const [campaign, setCampaign] = useState<Campaign | "new" | null>(null);
  const [code, setCode] = useState<Code | "new" | null>(null);

  if (me && !isOwner) return <section className="st-sheet"><Empty title="Bu bölüm platform sahibine açık" /></section>;

  return (
    <>
      <PageHead title="Kampanyalar" sub="Sitenin ziyaretçilere gösterdiği duyurular ve referans kodları" />
      <div className="st-grid st-grid-main">
        <section className="st-sheet">
          <div className="st-line" style={{ paddingTop: 0 }}>
            <h2>Kampanyalar</h2>
            <button className="st-btn" onClick={() => setCampaign("new")}>Kampanya ekle</button>
          </div>
          {campaigns.error && !campaigns.data ? (
            <LoadError message={campaigns.error} retry={campaigns.reload} />
          ) : !campaigns.data ? (
            <Skeleton rows={3} />
          ) : !campaigns.data.campaigns.length ? (
            <Empty title="Kampanya yok">Eklediğiniz kampanya sitenin üstünde veya açılır pencerede görünür.</Empty>
          ) : (
            campaigns.data.campaigns.map((c) => {
              const state = campaignState(c);
              return (
                <div className="st-line stack" key={c.id}>
                  <div>
                    <p className="st-strong">{c.title}</p>
                    <p className="st-sm st-mut">
                      {PLACEMENT[c.placement]}
                      {c.startsAt && `, başlangıç ${formatDateTime(c.startsAt)}`}
                      {c.endsAt && `, bitiş ${formatDateTime(c.endsAt)}`}
                    </p>
                  </div>
                  <span className={`st-tag ${state.tone}`}>{state.text}</span>
                  <button className="st-btn" aria-label={`${c.title} kampanyasını düzenle`} onClick={() => setCampaign(c)}>Düzenle</button>
                </div>
              );
            })
          )}
        </section>
        <section className="st-sheet">
          <div className="st-line" style={{ paddingTop: 0 }}>
            <h2>Referans kodları</h2>
            <button className="st-btn" onClick={() => setCode("new")}>Kod ekle</button>
          </div>
          {codes.error && !codes.data ? (
            <LoadError message={codes.error} retry={codes.reload} />
          ) : !codes.data ? (
            <Skeleton rows={3} />
          ) : !codes.data.codes.length ? (
            <Empty title="Referans kodu yok">Müşteri getiren kişiye kod verebilirsiniz.</Empty>
          ) : (
            codes.data.codes.map((c) => (
              <div className="st-line" key={c.id}>
                <div>
                  <p><span className="st-strong">{c.code}</span> {!c.isActive && <span className="st-tag">Kapalı</span>}</p>
                  <p className="st-sm st-mut">{c.ownerName}, {discountText(c)}</p>
                  <p className="st-sm st-mut">{c.usageCount}{c.usageLimit !== null && ` / ${c.usageLimit}`} kez kullanıldı</p>
                </div>
                <button className="st-btn" aria-label={`${c.code} kodunu düzenle`} onClick={() => setCode(c)}>Düzenle</button>
              </div>
            ))
          )}
        </section>
      </div>
      {campaign && <CampaignDialog item={campaign === "new" ? null : campaign} onClose={() => setCampaign(null)} onSaved={campaigns.reload} />}
      {code && <CodeDialog item={code === "new" ? null : code} onClose={() => setCode(null)} onSaved={codes.reload} />}
    </>
  );
}

/** İki formun ortak kaydet/sil akışı. */
function useSave(onSaved: () => Promise<void>, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(url: string, method: string, body: unknown, message: string) {
    setBusy(true);
    setError("");
    try {
      await api(url, method, body);
      await onSaved();
      toast.success(message);
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function DialogActions({ busy, error, onClose, onDelete }: { busy: boolean; error: string; onClose: () => void; onDelete?: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <>
      {error && <p className="st-err" role="alert">{error}</p>}
      <div className="st-acts">
        {onDelete && (
          <button type="button" className="st-btn plain warn mr-auto" disabled={busy} onClick={() => (sure ? onDelete() : setSure(true))}>
            {sure ? "Silmek için yeniden basın" : "Sil"}
          </button>
        )}
        <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
        <button className="st-btn primary" disabled={busy}>{busy ? "Kaydediliyor" : "Kaydet"}</button>
      </div>
    </>
  );
}

const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function CampaignDialog({ item, onClose, onSaved }: { item: Campaign | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({
    title: item?.title ?? "", subtitle: item?.subtitle ?? "", badge: item?.badge ?? "",
    ctaText: item?.ctaText ?? "", ctaHref: item?.ctaHref ?? "",
    placement: item?.placement ?? "banner", isActive: item?.isActive ?? true,
    startsAt: toLocalInput(item?.startsAt ?? null), endsAt: toLocalInput(item?.endsAt ?? null),
  });
  const { busy, error, run } = useSave(onSaved, onClose);
  const text = (key: "title" | "subtitle" | "badge" | "ctaText" | "ctaHref" | "startsAt" | "endsAt", props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="st-input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  );
  const url = `/api/studio/campaigns${item ? `/${item.id}` : ""}`;

  return (
    <Modal title={item ? "Kampanyayı düzenle" : "Kampanya ekle"} onClose={onClose} busy={busy} wide>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const iso = (value: string) => (value ? new Date(value).toISOString() : null);
          void run(url, item ? "PUT" : "POST", { ...form, startsAt: iso(form.startsAt), endsAt: iso(form.endsAt) }, "Kampanya kaydedildi");
        }}
      >
        <div className="st-form">
          <Field label="Başlık" wide>{text("title", { required: true })}</Field>
          <Field label="Açıklama" wide>{text("subtitle")}</Field>
          <Field label="Düğme yazısı">{text("ctaText", { required: true })}</Field>
          <Field label="Düğme bağlantısı" hint="/fiyatlar gibi bir sayfa veya tam adres.">{text("ctaHref", { required: true })}</Field>
          <Field label="Nerede görünsün">
            <select className="st-input" value={form.placement} onChange={(e) => setForm({ ...form, placement: e.target.value as Campaign["placement"] })}>
              {Object.entries(PLACEMENT).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          <Field label="Etiket" hint="Başlığın yanında küçük yazı, isteğe bağlı.">{text("badge")}</Field>
          <Field label="Başlangıç" hint="Boşsa hemen başlar.">{text("startsAt", { type: "datetime-local" })}</Field>
          <Field label="Bitiş" hint="Boşsa siz kapatana kadar sürer.">{text("endsAt", { type: "datetime-local", min: form.startsAt || undefined })}</Field>
          <label className="st-check wide"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Açık</label>
        </div>
        <DialogActions busy={busy} error={error} onClose={onClose} onDelete={item ? () => run(url, "DELETE", undefined, "Kampanya silindi") : undefined} />
      </form>
    </Modal>
  );
}

function CodeDialog({ item, onClose, onSaved }: { item: Code | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({
    code: item?.code ?? "", ownerName: item?.ownerName ?? "", discountType: item?.discountType ?? "percent",
    discountValue: item ? String(item.discountValue) : "", usageLimit: item?.usageLimit == null ? "" : String(item.usageLimit),
    notes: item?.notes ?? "", isActive: item?.isActive ?? true,
  });
  const { busy, error, run } = useSave(onSaved, onClose);
  const text = (key: "code" | "ownerName" | "discountValue" | "usageLimit" | "notes", props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="st-input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  );
  const url = `/api/studio/referral-codes${item ? `/${item.id}` : ""}`;

  return (
    <Modal title={item ? "Referans kodunu düzenle" : "Referans kodu ekle"} onClose={onClose} busy={busy}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            url,
            item ? "PUT" : "POST",
            { ...form, discountValue: Number(form.discountValue), usageLimit: form.usageLimit === "" ? null : Number(form.usageLimit) },
            "Referans kodu kaydedildi",
          );
        }}
      >
        <div className="st-form">
          <Field label="Kod">{text("code", { required: true, autoCapitalize: "characters" })}</Field>
          <Field label="Kime ait">{text("ownerName", { required: true })}</Field>
          <Field label="İndirim türü">
            <select className="st-input" value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value as Code["discountType"] })}>
              <option value="percent">Yüzde</option>
              <option value="fixed">Sabit tutar (TL)</option>
            </select>
          </Field>
          <Field label={form.discountType === "percent" ? "İndirim (%)" : "İndirim (TL)"}>
            {text("discountValue", { type: "number", min: 0, max: form.discountType === "percent" ? 100 : undefined, step: "any", required: true })}
          </Field>
          <Field label="Kullanım sınırı" hint="Boşsa sınırsız.">{text("usageLimit", { type: "number", min: 1 })}</Field>
          <Field label="Not">{text("notes")}</Field>
          <label className="st-check wide"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Açık</label>
        </div>
        <DialogActions busy={busy} error={error} onClose={onClose} onDelete={item ? () => run(url, "DELETE", undefined, "Referans kodu silindi") : undefined} />
      </form>
    </Modal>
  );
}
