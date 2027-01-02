"use client";

import { useState, useEffect } from "react";
import { WhatsAppButtons } from "@/components/whatsapp-contacts";
import { ANNUAL_DISCOUNT_PCT, PLAN_PRICE_TRY } from "@/lib/subscription-plans";

export default function TrialExpiredPage() {
  const [shopName, setShopName] = useState("Bayi");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (d.user?.fullName) setShopName(d.user.fullName);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-5 py-10">
      <div className="panel w-full max-w-lg p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Deneme süreniz doldu</h1>
        <p className="mt-3 text-slate-600">
          {shopName} için 7 günlük ücretsiz deneme bitti. Kayıtlarınız silinmedi, abonelik başlayınca kaldığınız yerden devam edersiniz.
        </p>
        <dl className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="figure small"><dt>Aylık</dt><dd>{PLAN_PRICE_TRY.monthly.toLocaleString("tr-TR")} TL</dd><p>İstediğiniz zaman bırakın</p></div>
          <div className="figure small"><dt>Yıllık</dt><dd>{PLAN_PRICE_TRY.annual.toLocaleString("tr-TR")} TL</dd><p>%{ANNUAL_DISCOUNT_PCT} indirimli, tek ödeme</p></div>
        </dl>
        <a href="/ayarlar/abonelik" className="primary-btn mt-6 w-full justify-center">Abonelik başlat</a>
        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-3 text-sm text-slate-600">Sorunuz varsa WhatsApp&apos;tan yazın.</p>
          <div className="flex flex-wrap gap-3">
            <WhatsAppButtons message="Merhaba, VibeGSM deneme süremi uzatmak veya abonelik başlatmak istiyorum." />
          </div>
        </div>
      </div>
    </div>
  );
}
