"use client";

import { useState } from "react";
import { api } from "@/components/studio/client";
import { useStudio, useUnsaved, type Pricing } from "@/components/studio/context";
import { Empty, Field, LoadError, PageHead, Skeleton } from "@/components/studio/ui";
import { MANUAL_PLANS } from "@/lib/studio-finance";
import { formatDateTime, formatMoney } from "@/lib/studio-format";
import { MODULES } from "@/lib/studio-tenant";
import { ANNUAL_DISCOUNT_PCT, PLAN_NAME, PLAN_PRICE_TRY } from "@/lib/subscription-plans";

export function PricingPage() {
  const { pricing, firms } = useStudio();
  return (
    <>
      <PageHead title="Paketler" />
      {pricing.error && !pricing.data ? (
        <section className="st-sheet"><LoadError message={pricing.error} retry={pricing.reload} /></section>
      ) : !pricing.data ? (
        <section className="st-sheet"><Skeleton rows={8} /></section>
      ) : (
        <div className="st-grid st-grid-main">
          <ManualPlans key={pricing.data.history[0]?.id ?? "ilk"} pricing={pricing.data} />
          <div className="st-grid">
            <section className="st-money">
              <h2>{PLAN_NAME}, sitede satılan plan</h2>
              <p className="sum">{PLAN_PRICE_TRY.monthly.toLocaleString("tr-TR")} <small>TL / ay</small></p>
              <p>Yıllık {formatMoney(PLAN_PRICE_TRY.annual)}, %{ANNUAL_DISCOUNT_PCT} indirimli. Bütün modüller açık.</p>
              <p className="mt-4">
                Bu fiyat ödeme sağlayıcısına bağlı, buradan değişmez.
                {firms.data && ` Bu planda ${firms.data.filter((f) => f.meta.plan === PLAN_NAME).length} firma var.`}
              </p>
            </section>
            <History pricing={pricing.data} />
          </div>
        </div>
      )}
    </>
  );
}

function ManualPlans({ pricing }: { pricing: Pricing }) {
  const { isOwner, ask, firms, pricing: state } = useStudio();
  const stored = {
    ...Object.fromEntries(MANUAL_PLANS.map((p) => [p, String(pricing[p])])),
    freeBranchLimit: String(pricing.freeBranchLimit),
    branchSurchargePrice: String(pricing.branchSurchargePrice),
    annualDiscountPct: String(pricing.addons?.annualDiscountPct ?? 0),
  } as Record<string, string>;
  const [form, setForm] = useState(stored);
  const [features, setFeatures] = useState(pricing.features);
  const dirty = Object.keys(stored).some((k) => form[k] !== stored[k]) || JSON.stringify(features) !== JSON.stringify(pricing.features);
  useUnsaved("fiyat", dirty);
  const number = (key: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="st-input" type="number" min={0} required aria-label={label} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  );

  function submit(event: React.FormEvent) {
    event.preventDefault();
    ask({
      title: "Yeni fiyatlar kaydedilsin mi?",
      body: <p className="st-mut">Yeni borç ve yenilemelerde bu fiyatlar önerilir. Önceden yazılmış borçlar değişmez.</p>,
      confirm: "Fiyatları kaydet",
      reasonLabel: "Gerekçe",
      run: async (reason) => {
        await api("/api/studio/pricing", "PUT", {
          ...Object.fromEntries(MANUAL_PLANS.map((p) => [p, Number(form[p])])),
          freeBranchLimit: Number(form.freeBranchLimit),
          branchSurchargePrice: Number(form.branchSurchargePrice),
          addons: { ...pricing.addons, annualDiscountPct: Number(form.annualDiscountPct) },
          features,
          reason,
        });
        await state.reload();
        return "Fiyatlar kaydedildi";
      },
    });
  }

  return (
    <form className="st-sheet" onSubmit={submit}>
      <h2>Elle tanımlanan planlar</h2>
      <p className="st-mut mt-1 mb-5">Studio&apos;dan açtığınız firmalarda kullanılır. Modüller yeni firma açarken hazır gelir, eski firmaları değiştirmez.</p>
      <fieldset disabled={!isOwner}>
        <table className="st-table">
          <thead><tr><th>Plan</th><th style={{ width: 130 }}>Aylık (TL)</th>{MODULES.map((m) => <th key={m.key}>{m.label}</th>)}</tr></thead>
          <tbody>
            {MANUAL_PLANS.map((p) => (
              <tr key={p}>
                <td>
                  <span className="st-strong">{p}</span>
                  {firms.data && <div className="st-sm st-mut">{firms.data.filter((f) => f.meta.plan === p).length} firma</div>}
                </td>
                <td data-l="Aylık (TL)">{number(p, `${p} aylık fiyatı`, { style: { maxWidth: 130 } })}</td>
                {MODULES.map((m) => (
                  <td key={m.key} data-l={m.label}>
                    <input
                      type="checkbox"
                      aria-label={`${p}, ${m.label}`}
                      style={{ width: 18, height: 18, accentColor: "var(--blue)" }}
                      checked={features[p]?.[m.key] !== false}
                      onChange={(e) => setFeatures({ ...features, [p]: { ...features[p], [m.key]: e.target.checked } })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="st-form mt-6">
          <Field label="Ücretsiz şube sayısı">{number("freeBranchLimit", "Ücretsiz şube sayısı")}</Field>
          <Field label="Fazla şube, aylık (TL)">{number("branchSurchargePrice", "Fazla şube ücreti")}</Field>
          <Field label="Yıllık ödeme indirimi (%)">{number("annualDiscountPct", "Yıllık indirim", { max: 100 })}</Field>
        </div>
      </fieldset>
      {dirty && (
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={() => { setForm(stored); setFeatures(pricing.features); }}>Geri al</button>
          <button className="st-btn primary">Fiyatları kaydet</button>
        </div>
      )}
    </form>
  );
}

function History({ pricing }: { pricing: Pricing }) {
  const { isOwner, ask, pricing: state } = useStudio();
  return (
    <section className="st-sheet">
      <h2>Fiyat geçmişi</h2>
      {!pricing.history.length && <Empty title="Değişiklik yok">Fiyat değiştirdiğinizde eski hali burada kalır.</Empty>}
      {pricing.history.slice(0, 8).map((h, i) => (
        <div className="st-line" key={h.id}>
          <div>
            <p>{h.reason}</p>
            <p className="st-sm st-mut">{formatDateTime(h.createdAt)}, {h.createdBy}</p>
            <p className="st-sm st-mut">{MANUAL_PLANS.map((p) => `${p} ${h.snapshot[p]}`).join(", ")} TL</p>
          </div>
          {isOwner && i > 0 && (
            <button
              className="st-btn"
              onClick={() =>
                ask({
                  title: "Bu fiyatlara dönülsün mü?",
                  body: <p className="st-mut">{MANUAL_PLANS.map((p) => `${p} ${formatMoney(h.snapshot[p])}`).join(", ")}.</p>,
                  confirm: "Geri dön",
                  run: async () => {
                    await api("/api/studio/pricing", "PATCH", { historyId: h.id });
                    await state.reload();
                    return "Eski fiyatlar geri geldi";
                  },
                })
              }
            >
              Geri dön
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
