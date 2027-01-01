"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { WhatsAppButtons } from "@/components/whatsapp-contacts";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; email: string | null; shopName: string; isNew: boolean };

function IconCheck(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

function Content() {
  const params = useSearchParams();
  const checkoutId = params.get("checkout_id");
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!checkoutId) {
      setState({ status: "error", message: "Geçersiz bağlantı — checkout bilgisi bulunamadı." });
      return;
    }
    fetch(`/api/subscriptions/complete?checkout_id=${encodeURIComponent(checkoutId)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          setState({ status: "error", message: json.error ?? "Bir şeyler ters gitti." });
          return;
        }
        setState({
          status: "success",
          email: json.email ?? null,
          shopName: json.shopName ?? "",
          isNew: Boolean(json.isNew),
        });
      })
      .catch(() => setState({ status: "error", message: "Bağlantı hatası. Sayfayı yenileyip tekrar deneyin." }));
  }, [checkoutId]);

  return (
    <section className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#030712] px-4 py-16" style={{ fontFamily: "'Satoshi', 'Plus Jakarta Sans', sans-serif" }}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_30%,rgba(59,130,246,0.12),transparent_50%)]" />

      <div className="relative w-full max-w-md">
        <div className="rounded-[32px] border border-white/10 bg-white/[0.03] backdrop-blur-2xl p-8 md:p-10 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] text-center">
          {state.status === "loading" && (
            <div className="flex flex-col items-center gap-4">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-400/20 border-t-blue-400" />
              <p className="text-sm text-slate-400">Ödemeniz doğrulanıyor…</p>
            </div>
          )}

          {state.status === "error" && (
            <div className="flex flex-col items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400">
                <svg className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </div>
              <p className="text-lg font-black text-white">Doğrulanamadı</p>
              <p className="text-sm text-slate-400">{state.message}</p>
              <p className="mt-2 text-sm text-slate-400">WhatsApp&apos;tan destek alın:</p>
              <div className="flex flex-wrap justify-center gap-3">
                <WhatsAppButtons message="Merhaba, VibeGSM ödemem doğrulanamadı, destek almak istiyorum." />
              </div>
            </div>
          )}

          {state.status === "success" && (
            <div className="flex flex-col items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <IconCheck className="w-8 h-8" />
              </div>
              <p className="text-xl font-black text-white">Ödemeniz alındı! 🎉</p>
              <p className="text-sm text-slate-400">{state.shopName} hesabınız hazır. Panelinize giriş yaptık.</p>

              <a href="/dashboard" className="mt-2 w-full rounded-full bg-blue-600 px-8 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700">
                Panele Git
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function SatinAlBasariliPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#030712]">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-400/20 border-t-blue-400" />
      </div>
    }>
      <Content />
    </Suspense>
  );
}
