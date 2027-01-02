"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, errorText } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { Field, Modal } from "@/components/studio/ui";
import { addDays, addMonths, todayIso } from "@/lib/studio-date";
import { isManualPlan, MANUAL_PLANS, normalizeLedgerEntry } from "@/lib/studio-finance";
import { formatDate, formatMoney } from "@/lib/studio-format";
import { collectCharge, ledgerPatch, newLedgerId } from "@/lib/studio-ledger";
import type { Firm } from "@/lib/studio-overview";
import { extendLicense, isSubscriber, licencePrice, MODULES } from "@/lib/studio-tenant";
import { PLAN_NAME } from "@/lib/subscription-plans";

const PAYMENT_DAYS = 7;

/** Borcu ödendi yapma onayı. Finans ekranı ve firma sayfası aynı işlemi kullanır. */
export function useCollect() {
  const { ask, saveFirm, me, today } = useStudio();
  return (firmId: string, firmName: string, charge: { id: string; remaining: number; description: string }, done?: () => void) =>
    ask({
      title: `${formatMoney(charge.remaining)} ödendi olarak işaretlensin mi?`,
      body: <p className="st-mut">{firmName}, {charge.description || "açıklamasız borç"}. Bugün tarihli tahsilat kaydı oluşur.</p>,
      confirm: "Ödendi yap",
      run: async () => {
        await saveFirm(firmId, (fresh) => {
          const before = fresh.meta.billingLedger;
          const after = collectCharge(before, charge.id, today, me?.fullName ?? "Studio");
          if (after === before) throw new Error("Bu borç zaten kapanmış. Sayfayı yenileyin.");
          return { meta: { billingLedger: ledgerPatch(before, after) } };
        });
        done?.();
        return "Ödeme kaydedildi";
      },
    });
}

export function ExtendDialog({ firm, onClose }: { firm: Firm; onClose: () => void }) {
  const { saveFirm, pricing, today, me } = useStudio();
  const offer = pricing.data ? extendLicense(firm.meta, pricing.data, today) : null;
  const [amount, setAmount] = useState(offer ? String(offer.amount) : "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!offer) return null;
  const due = addDays(today, PAYMENT_DAYS);
  const price = Number(amount);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 5) return setError("Gerekçe en az 5 karakter olmalı.");
    if (!Number.isFinite(price) || price < 0) return setError("Tutar sıfır veya daha büyük olmalı.");
    setBusy(true);
    setError("");
    try {
      await saveFirm(firm.id, (fresh) => {
        const ledger = fresh.meta.billingLedger;
        const next = extendLicense(fresh.meta, pricing.data!, today);
        const charge = normalizeLedgerEntry({
          id: newLedgerId(),
          type: "CHARGE",
          category: "LICENSE",
          amount: price,
          description: `12 aylık lisans${fresh.meta.plan ? `, ${fresh.meta.plan} planı` : ""}`,
          date: today,
          dueDate: due,
          sourceModule: "BILLING",
          createdBy: me?.fullName,
        });
        return {
          actionType: "QUICK_EXTEND",
          reason: reason.trim(),
          meta: {
            licenseEnd: next.licenseEnd,
            ...(fresh.meta.licenseStart ? {} : { licenseStart: today }),
            ...(price > 0 ? { billingLedger: ledgerPatch(ledger, [...ledger, charge]) } : {}),
          },
        };
      });
      toast.success(`${firm.fullName} lisansı uzatıldı`);
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title={`${firm.fullName} lisansını 1 yıl uzat`} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        {isSubscriber(firm.meta) && (
          <p className="st-note amber">Bu firmanın aboneliği var ve ödemesi kendiliğinden alınıyor. Elle uzatırsanız iki kez ücret yazılabilir.</p>
        )}
        <div className="st-change">
          <div><span className="st-sm st-mut">Şimdiki bitiş</span><b>{formatDate(firm.meta.licenseEnd) || "Lisans yok"}</b></div>
          <div><span className="st-sm st-mut">Yeni bitiş</span><b>{formatDate(offer.licenseEnd)}</b></div>
        </div>
        <div className="st-grid">
          <Field
            label="Borç tutarı (TL)"
            hint={
              price > 0 ? `Son ödeme ${formatDate(due)}.${offer.discountPct ? ` Öneride %${offer.discountPct} yıllık indirim var.` : ""}`
              : firm.meta.plan ? "Borç kaydı oluşmaz." : "Firmanın planı seçili değil. Tutar yazmazsanız borç kaydı oluşmaz."
            }
          >
            <input className="st-input" type="number" min={0} step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Gerekçe" hint="İşlem geçmişinde görünür.">
            <input className="st-input" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Uzatılıyor" : "1 yıl uzat"}</button>
        </div>
      </form>
    </Modal>
  );
}

const USER_ROLES = [
  ["MANAGER", "Mağaza yöneticisi"],
  ["ADMIN", "Yönetici"],
  ["CASHIER", "Kasiyer"],
  ["TECHNICIAN", "Teknisyen"],
  ["ACCOUNTANT", "Muhasebe"],
] as const;

export const roleLabel = (role: string) => USER_ROLES.find(([key]) => key === role)?.[1] ?? role;
export const PLAN_OPTIONS = [PLAN_NAME, ...MANUAL_PLANS];
export const planLabel = (plan: string) => (plan === PLAN_NAME ? `${PLAN_NAME} (tek plan, bütün özellikler)` : plan);

export function NewFirmDialog({ onClose }: { onClose: () => void }) {
  const { pricing, firms } = useStudio();
  const router = useRouter();
  const [kind, setKind] = useState<"customer" | "lead">("customer");
  const [form, setForm] = useState({
    fullName: "", authorizedPerson: "", phone: "", city: "", taxOffice: "", taxNumber: "",
    email: "", password: "", role: "MANAGER",
    plan: PLAN_NAME as string, months: "12", start: todayIso(), branchLimit: "5", amount: "", due: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((old) => ({ ...old, [key]: e.target.value }));

  const months = Number(form.months);
  const suggested = pricing.data ? licencePrice({ plan: form.plan, branchLimit: Number(form.branchLimit) || 1 }, months, pricing.data) : null;
  const amount = form.amount === "" ? suggested?.amount ?? 0 : Number(form.amount);
  const due = form.due || addDays(form.start || todayIso(), PAYMENT_DAYS);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const wantsLogin = kind === "customer" || form.email || form.password;
    if (wantsLogin && form.password.length < 6) return setError("Giriş şifresi en az 6 karakter olmalı.");
    if (kind === "customer" && !(amount >= 0)) return setError("Tutar sıfır veya daha büyük olmalı.");
    setBusy(true);
    setError("");

    const contact = {
      authorizedPerson: form.authorizedPerson.trim(),
      city: form.city.trim(),
      taxOffice: form.taxOffice.trim(),
      taxNumber: form.taxNumber.trim(),
    };
    const planFeatures = isManualPlan(form.plan) ? pricing.data?.features[form.plan] : undefined;
    const licence = {
      plan: form.plan,
      licenseStart: form.start,
      licenseEnd: addMonths(form.start, months),
      branchLimit: Number(form.branchLimit) || 1,
      leadStatus: "WON",
      modules: Object.fromEntries(MODULES.map((m) => [m.key, planFeatures ? planFeatures[m.key] !== false : true])),
      billingLedger:
        amount > 0
          ? [normalizeLedgerEntry({
              id: newLedgerId(),
              type: "CHARGE",
              category: "LICENSE",
              amount,
              description: `${months} aylık lisans, ${form.plan} planı`,
              date: form.start,
              dueDate: due,
              sourceModule: "BILLING",
            })]
          : [],
    };
    try {
      const created = await api<{ data: { id: string } }>("/api/studio/customers", "POST", {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        authorizedPerson: contact.authorizedPerson,
        initialPassword: form.password,
        initialUserRole: form.role,
        creditLimit: 0,
        notes: JSON.stringify({ ...contact, ...(kind === "customer" ? licence : { leadStatus: "LEAD" }) }),
      });
      await firms.reload();
      toast.success(kind === "customer" ? "Firma oluşturuldu" : "Aday eklendi");
      router.push(`/studio/portfolio/${created.data.id}`);
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title="Yeni firma" onClose={onClose} busy={busy} wide>
      <form onSubmit={submit}>
        <div className="st-seg mb-4" role="group" aria-label="Kayıt türü">
          <button type="button" aria-pressed={kind === "customer"} onClick={() => setKind("customer")}>Müşteri</button>
          <button type="button" aria-pressed={kind === "lead"} onClick={() => setKind("lead")}>Aday</button>
        </div>
        <div className="st-form">
          <Field label="Firma adı" wide><input className="st-input" required value={form.fullName} onChange={set("fullName")} /></Field>
          <Field label="Yetkili"><input className="st-input" value={form.authorizedPerson} onChange={set("authorizedPerson")} /></Field>
          <Field label="Telefon"><input className="st-input" type="tel" required value={form.phone} onChange={set("phone")} /></Field>
          <Field label="Şehir"><input className="st-input" value={form.city} onChange={set("city")} /></Field>
          <Field label="Vergi dairesi"><input className="st-input" value={form.taxOffice} onChange={set("taxOffice")} /></Field>
          <Field label="Vergi numarası"><input className="st-input" inputMode="numeric" value={form.taxNumber} onChange={set("taxNumber")} /></Field>
          {kind === "customer" && (
            <>
              <Field label="Giriş e-postası"><input className="st-input" type="email" required value={form.email} onChange={set("email")} autoComplete="off" /></Field>
              <Field label="İlk şifre" hint="En az 6 karakter.">
                <input className="st-input" type="password" required value={form.password} onChange={set("password")} autoComplete="new-password" />
              </Field>
              <Field label="Rol">
                <select className="st-input" value={form.role} onChange={set("role")}>
                  {USER_ROLES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </Field>
              <Field label="Plan">
                <select className="st-input" value={form.plan} onChange={set("plan")}>
                  {PLAN_OPTIONS.map((p) => <option key={p} value={p}>{planLabel(p)}</option>)}
                </select>
              </Field>
              <Field label="Süre">
                <select className="st-input" value={form.months} onChange={set("months")}>
                  <option value="1">1 ay</option>
                  <option value="6">6 ay</option>
                  <option value="12">12 ay</option>
                  <option value="24">24 ay</option>
                </select>
              </Field>
              <Field label="Başlangıç" hint={form.start ? `Bitiş ${formatDate(addMonths(form.start, months))}` : undefined}>
                <input className="st-input" type="date" required value={form.start} onChange={set("start")} />
              </Field>
              <Field label="Şube hakkı"><input className="st-input" type="number" min={1} required value={form.branchLimit} onChange={set("branchLimit")} /></Field>
              <Field label="İlk borç (TL)" hint={suggested ? `Plan fiyatına göre ${formatMoney(suggested.amount)}. Sıfır yazarsanız kayıt oluşmaz.` : undefined}>
                <input className="st-input" type="number" min={0} step="any" value={form.amount === "" ? String(suggested?.amount ?? "") : form.amount} onChange={set("amount")} />
              </Field>
              <Field label="Son ödeme günü"><input className="st-input" type="date" value={due} onChange={set("due")} /></Field>
            </>
          )}
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Oluşturuluyor" : kind === "customer" ? "Firmayı oluştur" : "Adayı ekle"}</button>
        </div>
      </form>
    </Modal>
  );
}
