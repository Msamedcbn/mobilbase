"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorText } from "@/components/studio/client";
import { Field } from "@/components/studio/ui";

const canAccessStudio = (role?: string) => role === "PLATFORM_OWNER" || role === "STUDIO_OPERATOR";

export default function StudioLoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/auth/me")
      .then((json) => (canAccessStudio(json?.user?.role) ? router.replace("/studio") : setChecking(false)))
      .catch(() => setChecking(false));
  }, [router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const json = await api("/api/auth/login", "POST", form);
      if (!canAccessStudio(json?.user?.role)) {
        await api("/api/auth/logout", "POST");
        throw new Error("Bu hesap Studio'ya giremez. Mağaza hesabıyla mağaza girişini kullanın.");
      }
      router.replace("/studio");
      router.refresh();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <main className="st-login">
      <section className="st-sheet" aria-busy={checking}>
        <div className="st-brand mb-6"><img src="/icon-square.png" alt="" /><span>Studio</span></div>
        <h1>Giriş</h1>
        <form onSubmit={submit} className="st-grid mt-5">
          <Field label="E-posta"><input className="st-input" type="email" autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Şifre"><input className="st-input" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          {error && <p className="st-err" role="alert" style={{ margin: 0 }}>{error}</p>}
          <button className="st-btn primary" disabled={busy || checking}>{busy ? "Giriş yapılıyor" : "Giriş yap"}</button>
        </form>
      </section>
    </main>
  );
}
