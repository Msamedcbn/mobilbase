"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AuditList, type AuditLog } from "@/components/studio/audit";
import { api, errorText, useApi } from "@/components/studio/client";
import { useStudio, useUnsaved } from "@/components/studio/context";
import { ExtendDialog, PLAN_OPTIONS, planLabel } from "@/components/studio/firm-actions";
import { FirmFinance } from "@/components/studio/firm-finance";
import { FirmSales } from "@/components/studio/firm-sales";
import { FirmUsers } from "@/components/studio/firm-users";
import { NewTicketDialog, TicketTag, TicketThread, waitText } from "@/components/studio/tickets";
import { Empty, Field, FirmTag, LoadError, Modal, Skeleton, Switch } from "@/components/studio/ui";
import { openCharges } from "@/lib/studio-finance";
import { formatDate, formatDateTime, formatMoney, relativeDay } from "@/lib/studio-format";
import { ticketWaitDays, type Firm } from "@/lib/studio-overview";
import { accessEnd, firmStatus, isAnnualSubscription, isModuleOn, isSubscriber, MODULES } from "@/lib/studio-tenant";

const TABS = [
  { key: "ozet", label: "Özet", view: Summary },
  { key: "lisans", label: "Lisans ve modüller", view: Licence },
  { key: "finans", label: "Finans", view: FirmFinance },
  { key: "destek", label: "Destek", view: Tickets },
  { key: "kullanicilar", label: "Kullanıcılar ve roller", view: FirmUsers },
  { key: "satis", label: "Satış takibi", view: FirmSales },
  { key: "gecmis", label: "Geçmiş", view: History },
];

export function FirmPage({ id }: { id: string }) {
  const { firms, today } = useStudio();
  const params = useSearchParams();
  const firm = firms.data?.find((f) => f.id === id);

  if (!firm) {
    return (
      <>
        <Link className="st-back" href="/studio/portfolio">Firmalara dön</Link>
        <section className="st-sheet">
          {firms.error && !firms.data ? (
            <LoadError message={firms.error} retry={firms.reload} />
          ) : !firms.data ? (
            <Skeleton rows={7} />
          ) : (
            <Empty title="Bu firma bulunamadı">Silinmiş olabilir.<div><Link className="st-btn" href="/studio/portfolio">Firma listesine dön</Link></div></Empty>
          )}
        </section>
      </>
    );
  }

  const tab = TABS.find((t) => t.key === params.get("sekme")) ?? TABS[0];
  return (
    <>
      <Link className="st-back" href="/studio/portfolio">Firmalara dön</Link>
      <div className="st-head">
        <div>
          <h1>{firm.fullName}</h1>
          <div className="st-sub"><FirmTag firm={firm} today={today} /></div>
        </div>
        <ExtendButton firm={firm} />
      </div>
      <div className="st-grid st-firm">
        <FirmSide firm={firm} compact={tab.key !== "ozet"} />
        <section className="st-sheet">
          <nav className="st-tabs" aria-label="Firma bölümleri">
            {TABS.map((t) => (
              <Link key={t.key} href={`/studio/portfolio/${id}${t.key === "ozet" ? "" : `?sekme=${t.key}`}`} scroll={false} aria-current={t === tab ? "page" : undefined}>
                {t.label}
              </Link>
            ))}
          </nav>
          <tab.view key={tab.key} firm={firm} />
        </section>
      </div>
    </>
  );
}

function ExtendButton({ firm }: { firm: Firm }) {
  const { isOwner, pricing } = useStudio();
  const [open, setOpen] = useState(false);
  if (!isOwner) return null;
  return (
    <>
      <button className="st-btn primary" disabled={!pricing.data} onClick={() => setOpen(true)}>1 yıl uzat</button>
      {open && <ExtendDialog firm={firm} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Telefonda kişi bilgileri yalnızca Özet sekmesinde görünür, yoksa sekmenin içeriği ekranın altında kalır. */
function FirmSide({ firm, compact }: { firm: Firm; compact: boolean }) {
  const { today, isOwner } = useStudio();
  const [editing, setEditing] = useState(false);
  const { meta } = firm;
  const end = accessEnd(meta);
  const open = openCharges(meta.billingLedger, today);
  const debt = open.reduce((sum, e) => sum + e.remaining, 0);
  const late = open.filter((e) => e.overdue).length;
  const phoneDigits = firm.phone.replace(/\D/g, "").replace(/^0?(?=5\d{9}$)/, "90");

  return (
    <aside className={`st-sheet st-side ${compact ? "compact" : ""}`}>
      <dl className="st-kv st-key-facts">
        <div>
          <dt>{meta.isTrial ? "Deneme bitişi" : "Lisans bitişi"}</dt>
          <dd className="st-strong" style={{ fontSize: 19 }}>{formatDate(end) || "Tarih yok"}</dd>
          {end && <dd className="st-sm st-mut">{relativeDay(today, end)}</dd>}
        </div>
        <div>
          <dt>Ödenmemiş borç</dt>
          <dd className={`st-strong ${late ? "st-red" : ""}`} style={{ fontSize: 19 }}>{debt ? formatMoney(debt) : "Yok"}</dd>
          {late > 0 && <dd className="st-sm st-red">{late} ödeme gecikti</dd>}
        </div>
      </dl>
      <dl className="st-kv">
        {meta.authorizedPerson && <div><dt>Yetkili</dt><dd>{meta.authorizedPerson}</dd></div>}
        {firm.phone && (
          <div>
            <dt>Telefon</dt>
            <dd>
              <a className="st-link" href={`tel:${firm.phone.replace(/\s/g, "")}`}>{firm.phone}</a>
              {/^905\d{9}$/.test(phoneDigits) && <>, <a className="st-link" href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noreferrer">WhatsApp</a></>}
            </dd>
          </div>
        )}
        {firm.email && <div><dt>E-posta</dt><dd><a className="st-link" href={`mailto:${firm.email}`}>{firm.email}</a></dd></div>}
        {meta.city && <div><dt>Şehir</dt><dd>{meta.city}</dd></div>}
        {(meta.taxOffice || meta.taxNumber) && <div><dt>Vergi</dt><dd>{[meta.taxOffice, meta.taxNumber].filter(Boolean).join(", ")}</dd></div>}
      </dl>
      {isOwner && <button className="st-btn" onClick={() => setEditing(true)}>Bilgileri düzenle</button>}
      {editing && <ContactDialog firm={firm} onClose={() => setEditing(false)} />}
    </aside>
  );
}

function ContactDialog({ firm, onClose }: { firm: Firm; onClose: () => void }) {
  const { saveFirm } = useStudio();
  const initial = {
    fullName: firm.fullName,
    phone: firm.phone,
    email: firm.email ?? "",
    authorizedPerson: firm.meta.authorizedPerson,
    city: firm.meta.city,
    taxOffice: firm.meta.taxOffice,
    taxNumber: firm.meta.taxNumber,
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = (key: keyof typeof form, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="st-input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const changed = Object.fromEntries(
      Object.entries(form).map(([k, v]) => [k, v.trim()]).filter(([k, v]) => v !== initial[k as keyof typeof form]),
    );
    const { fullName, phone, email, ...meta } = changed;
    try {
      await saveFirm(firm.id, () => ({ fullName, phone, email, meta }));
      toast.success("Firma bilgileri kaydedildi");
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title="Firma bilgileri" onClose={onClose} busy={busy} wide>
      <form onSubmit={submit}>
        <div className="st-form">
          <Field label="Firma adı" wide>{input("fullName", { required: true })}</Field>
          <Field label="Yetkili">{input("authorizedPerson")}</Field>
          <Field label="Telefon">{input("phone", { type: "tel", required: true })}</Field>
          <Field label="E-posta">{input("email", { type: "email" })}</Field>
          <Field label="Şehir">{input("city")}</Field>
          <Field label="Vergi dairesi">{input("taxOffice")}</Field>
          <Field label="Vergi numarası">{input("taxNumber", { inputMode: "numeric" })}</Field>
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

type Activity = { branches: Array<{ id: string; name: string; lastIncomeAt: string | null }>; incomeLast30: number; repairsLast30: number; userCount: number };

function Summary({ firm }: { firm: Firm }) {
  const { today, isOwner, ask, firms } = useStudio();
  const router = useRouter();
  const activity = useApi<Activity>(`/api/studio/customers/${firm.id}/activity`);
  const { meta } = firm;
  const status = firmStatus(meta, today);
  const waiting = meta.tickets.filter((t) => ticketWaitDays(t, today) !== null).length;

  const freeze = () =>
    ask({
      title: meta.isFrozen ? `${firm.fullName} yeniden açılsın mı?` : `${firm.fullName} dondurulsun mu?`,
      body: (
        <p className="st-mut">
          {meta.isFrozen
            ? "Dondurma sırasında kapatılan kullanıcılar yeniden giriş yapabilir."
            : "Firmanın bütün kullanıcıları sistemden çıkar ve giriş yapamaz. Veriler silinmez."}
        </p>
      ),
      confirm: meta.isFrozen ? "Yeniden aç" : "Firmayı dondur",
      danger: !meta.isFrozen,
      reasonLabel: "Gerekçe",
      run: async (reason) => {
        await api(`/api/studio/customers/${firm.id}/tenant-admin`, "POST", { action: meta.isFrozen ? "UNFREEZE" : "FREEZE", reason });
        await firms.reload();
        return meta.isFrozen ? "Firma yeniden açıldı" : "Firma donduruldu";
      },
    });

  const remove = () =>
    ask({
      title: `${firm.fullName} silinsin mi?`,
      body: <p className="st-mut">Firma kaydı kalıcı olarak silinir, geri alınamaz. Yalnızca erişimi kapatmak için dondurun.</p>,
      confirm: "Kalıcı olarak sil",
      danger: true,
      reasonLabel: "Gerekçe",
      run: async (reason) => {
        await api(`/api/studio/customers/${firm.id}`, "DELETE", { reason });
        router.push("/studio/portfolio");
        void firms.reload();
        return "Firma silindi";
      },
    });

  return (
    <>
      {status === "EXPIRED" && !meta.isTrial && (
        <p className="st-note">Lisans süresi doldu ama firma sistemi kullanmaya devam ediyor. Erişimi kapatmak için firmayı dondurun.</p>
      )}
      {status === "EXPIRED" && meta.isTrial && <p className="st-note">Deneme süresi doldu. Lisans uzatılana kadar firma giriş yapamaz.</p>}
      {waiting > 0 && (
        <div className="st-note amber">
          <p>{waiting} destek talebi yanıt bekliyor.</p>
          <Link className="st-btn" href={`/studio/portfolio/${firm.id}?sekme=destek`}>Talepleri aç</Link>
        </div>
      )}

      <h2>Son 30 gün</h2>
      {activity.error && !activity.data ? (
        <LoadError message={activity.error} retry={activity.reload} />
      ) : !activity.data ? (
        <Skeleton rows={3} />
      ) : (
        <div className="st-two mt-3">
          <div>
            <div className="st-line"><span>Gelir kaydı</span><b>{activity.data.incomeLast30}</b></div>
            <div className="st-line"><span>Servis kaydı</span><b>{activity.data.repairsLast30}</b></div>
            <div className="st-line"><span>Açık kullanıcı</span><b>{activity.data.userCount}</b></div>
          </div>
          <div>
            <h3>Şubeler <span className="st-mut">{activity.data.branches.length}{meta.branchLimit > 0 && ` / ${meta.branchLimit}`}</span></h3>
            {!activity.data.branches.length && <p className="st-mut mt-2">Firma henüz şube açmadı.</p>}
            {activity.data.branches.map((b) => (
              <div className="st-line" key={b.id}>
                <span>{b.name}</span>
                <span className="st-sm st-mut">{b.lastIncomeAt ? `Son gelir ${formatDateTime(b.lastIncomeAt)}` : "Gelir kaydı yok"}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {isOwner && (
        <div className="st-gap">
          <h2>Erişim</h2>
          <div className="st-line stack">
            <div>
              <p className="st-strong">{meta.isFrozen ? "Firma dondurulmuş" : "Firmayı dondur"}</p>
              <p className="st-sm st-mut">{meta.isFrozen ? "Kullanıcılar giriş yapamıyor." : "Kullanıcılar giriş yapamaz, veriler durur."}</p>
            </div>
            <button className="st-btn" onClick={freeze}>{meta.isFrozen ? "Yeniden aç" : "Dondur"}</button>
          </div>
          <div className="st-line stack">
            <div>
              <p className="st-strong">Firmayı sil</p>
              <p className="st-sm st-mut">Geri alınamaz.</p>
            </div>
            <button className="st-btn plain warn" onClick={remove}>Sil</button>
          </div>
        </div>
      )}
    </>
  );
}

function Licence({ firm }: { firm: Firm }) {
  const { isOwner, saveFirm } = useStudio();
  const { meta } = firm;
  const stored = { plan: meta.plan, licenseStart: meta.licenseStart, licenseEnd: meta.licenseEnd, branchLimit: String(meta.branchLimit || "") };
  const [edits, setEdits] = useState<Partial<typeof stored>>({});
  const form = { ...stored, ...edits };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const changed = (Object.keys(stored) as Array<keyof typeof stored>).filter((k) => form[k] !== stored[k]);
  useUnsaved("lisans", changed.length > 0);

  const plans = form.plan && !PLAN_OPTIONS.includes(form.plan as never) ? [form.plan, ...PLAN_OPTIONS] : PLAN_OPTIONS;
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdits({ ...edits, [key]: e.target.value });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.licenseStart && form.licenseEnd && form.licenseEnd < form.licenseStart) return setError("Bitiş tarihi başlangıçtan önce olamaz.");
    setBusy(true);
    setError("");
    try {
      const sent = Object.fromEntries(changed.map((k) => [k, k === "branchLimit" ? Number(form[k]) : form[k]]));
      await saveFirm(firm.id, () => ({ meta: sent }));
      setEdits({});
      toast.success("Lisans kaydedildi");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {isSubscriber(meta) && (
        <p className="st-note blue">
          {isAnnualSubscription(meta) ? "Yıllık" : "Aylık"} aboneliği var, ödeme her dönem kendiliğinden alınıyor.
          {meta.polarCancelAtPeriodEnd && " Firma aboneliği iptal etti, dönem sonunda bitecek."}
        </p>
      )}
      <form onSubmit={submit}>
        <h2>Lisans</h2>
        <fieldset className="st-form mt-3" disabled={!isOwner || busy}>
          <Field label="Plan">
            <select className="st-input" value={form.plan} onChange={set("plan")}>
              {!stored.plan && <option value="">Seçilmedi</option>}
              {plans.map((p) => <option key={p} value={p}>{planLabel(p)}</option>)}
            </select>
          </Field>
          <Field label="Şube hakkı"><input className="st-input" type="number" min={1} value={form.branchLimit} onChange={set("branchLimit")} /></Field>
          <Field label="Başlangıç"><input className="st-input" type="date" value={form.licenseStart} onChange={set("licenseStart")} /></Field>
          <Field label="Bitiş" hint="Buradan değiştirmek borç kaydı oluşturmaz."><input className="st-input" type="date" value={form.licenseEnd} onChange={set("licenseEnd")} /></Field>
        </fieldset>
        {error && <p className="st-err" role="alert">{error}</p>}
        {changed.length > 0 && (
          <div className="st-acts">
            <button type="button" className="st-btn" onClick={() => setEdits({})} disabled={busy}>Geri al</button>
            <button className="st-btn primary" disabled={busy}>{busy ? "Kaydediliyor" : "Kaydet"}</button>
          </div>
        )}
      </form>
      <Modules firm={firm} />
    </>
  );
}

function Modules({ firm }: { firm: Firm }) {
  const { isOwner, saveFirm } = useStudio();
  const [busy, setBusy] = useState("");

  async function toggle(key: string, label: string, on: boolean) {
    setBusy(key);
    try {
      await saveFirm(firm.id, () => ({ meta: { modules: { [key]: on } } }));
      toast.success(`${label} ${on ? "açıldı" : "kapatıldı"}`);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="st-gap">
      <h2>Modüller</h2>
      <p className="st-mut mt-1">Kapalı modül firmanın menüsünde görünmez. Veriler silinmez.</p>
      <div className="mt-2">
        {MODULES.map((m) => (
          <div className="st-line" key={m.key}>
            <span>{m.label}</span>
            <Switch on={isModuleOn(firm.meta.modules, m.key)} label={m.label} disabled={!isOwner || Boolean(busy)} onChange={(on) => toggle(m.key, m.label, on)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Tickets({ firm }: { firm: Firm }) {
  const { today, isOwner } = useStudio();
  const [openId, setOpenId] = useState("");
  const [adding, setAdding] = useState(false);
  const current = firm.meta.tickets.find((t) => t.id === openId);

  if (current) {
    return (
      <>
        <button className="st-back" onClick={() => setOpenId("")}>Taleplere dön</button>
        <TicketThread firm={firm} ticket={current} />
      </>
    );
  }
  return (
    <>
      <div className="st-line" style={{ paddingTop: 0 }}>
        <h2>Destek talepleri</h2>
        {isOwner && <button className="st-btn" onClick={() => setAdding(true)}>Talep aç</button>}
      </div>
      {!firm.meta.tickets.length && <Empty title="Talep yok">Firma kendi panelinden talep açtığında burada görünür.</Empty>}
      {[...firm.meta.tickets].reverse().map((t) => (
        <button key={t.id} className="st-line w-full text-left" onClick={() => setOpenId(t.id)}>
          <span>
            <span className="st-strong block">{t.title}</span>
            <span className="st-sm st-mut">{formatDate(t.createdAt)}, {waitText(t, today).toLocaleLowerCase("tr-TR")}</span>
          </span>
          <TicketTag ticket={t} today={today} />
        </button>
      ))}
      {adding && <NewTicketDialog firm={firm} onClose={() => setAdding(false)} />}
    </>
  );
}

function History({ firm }: { firm: Firm }) {
  const audit = useApi<{ logs: AuditLog[] }>(`/api/studio/audit?targetId=${firm.id}&take=100`);
  const { firms } = useStudio();
  const { reload } = audit;
  useEffect(() => void reload(), [firms.data, reload]);
  return (
    <>
      <h2 className="mb-2">İşlem geçmişi</h2>
      <AuditList state={audit} logs={audit.data?.logs ?? []} />
    </>
  );
}
