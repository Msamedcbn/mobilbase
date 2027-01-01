"use client";

import { useEffect, useRef, useState } from "react";
import { SESSION_STATE_HEADER } from "@/lib/session-policy";

type Reason = "expired" | "wrong-account";

const canUseStudio = (role?: string) => role === "PLATFORM_OWNER" || role === "STUDIO_OPERATOR";
const isStudio = () => window.location.pathname.startsWith("/studio");

/**
 * Oturum bittiğinde açık ekranın sessizce çalışmaz hale gelmesini önler.
 *
 * Middleware, oturum yüzünden reddettiği API isteklerini SESSION_STATE_HEADER
 * ile işaretler. O istek burada bekletilir, yerinde giriş istenir ve girişten
 * sonra yeniden gönderilir; sepet ya da yarım form kaybolmaz. Reddedilen istek
 * route'a hiç ulaşmadığı için tekrar göndermek çift kayıt oluşturmaz.
 */
export function SessionGuard() {
  const [reason, setReason] = useState<Reason | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const nativeFetch = useRef<typeof window.fetch | null>(null);
  const currentUserId = useRef<string | null>(null);
  const waiters = useRef<Array<(loggedIn: boolean) => void>>([]);

  useEffect(() => {
    const original = window.fetch;
    const send = original.bind(window);
    nativeFetch.current = send;

    const guarded: typeof window.fetch = async (input, init) => {
      const retryInput = input instanceof Request ? input.clone() : input;
      const response = await send(input, init);

      const state = response.headers.get(SESSION_STATE_HEADER) as Reason | null;
      if (state) {
        const loggedIn = await new Promise<boolean>((resolve) => {
          waiters.current.push(resolve);
          setReason(state);
        });
        return loggedIn ? send(retryInput, init) : response;
      }

      // Giriş yapan kişinin ekranı açan kişiyle aynı olup olmadığını bilmek için.
      if (response.ok && response.url.endsWith("/api/auth/me")) {
        response
          .clone()
          .json()
          .then((json) => {
            currentUserId.current = json?.user?.userId ?? null;
          })
          .catch(() => {});
      }
      return response;
    };

    window.fetch = guarded;
    return () => {
      if (window.fetch === guarded) window.fetch = original;
    };
  }, []);

  function settle(loggedIn: boolean) {
    const pending = waiters.current;
    waiters.current = [];
    setReason(null);
    setPassword("");
    setError("");
    pending.forEach((resolve) => resolve(loggedIn));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const send = nativeFetch.current;
    if (!send) return;
    setError("");
    setLoading(true);
    try {
      const res = await send("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Giriş yapılamadı.");
        return;
      }
      if (isStudio() && !canUseStudio(json?.user?.role)) {
        setError("Bu hesabın Studio yetkisi yok. Studio hesabınızla giriş yapın.");
        return;
      }
      // Başka biri girdiyse ekrandaki veriler ona ait değildir.
      if (currentUserId.current && currentUserId.current !== json?.user?.userId) {
        window.location.reload();
        return;
      }
      settle(true);
    } catch {
      setError("Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.");
    } finally {
      setLoading(false);
    }
  }

  if (!reason) return null;

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div data-session-dialog className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="session-dialog-title" className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="session-dialog-title" className="text-lg font-bold text-slate-900">
          {reason === "expired" ? "Oturumunuz sona erdi" : "Başka bir hesapla giriş yapılmış"}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          {reason === "expired"
            ? "Giriş yapın, işleminiz kaldığı yerden devam etsin."
            : "Bu tarayıcıda Studio yetkisi olmayan bir hesap açık. Devam etmek için Studio hesabınızla giriş yapın."}
        </p>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="session-email" className="mb-1.5 block text-xs font-semibold text-slate-600">E-posta</label>
            <input id="session-email" type="email" autoComplete="username" required autoFocus className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="session-password" className="mb-1.5 block text-xs font-semibold text-slate-600">Şifre</label>
            <input id="session-password" type="password" autoComplete="current-password" required className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={loading} className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-500 disabled:opacity-60">
            {loading ? "Giriş yapılıyor..." : "Giriş yap ve devam et"}
          </button>
          <button type="button" onClick={() => settle(false)} className="w-full text-sm font-semibold text-slate-500 hover:text-slate-800">
            Vazgeç
          </button>
        </form>
      </div>
    </div>
  );
}
