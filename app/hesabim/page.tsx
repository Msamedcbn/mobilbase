"use client";

import { useState } from "react";
import { toast } from "sonner";
import { logout, roleLabel, useShopSession } from "@/components/shop/access";

const FIELDS = [
  { name: "currentPassword", label: "Mevcut şifre", autoComplete: "current-password", minLength: 6 },
  { name: "newPassword", label: "Yeni şifre (en az 8 karakter)", autoComplete: "new-password", minLength: 8 },
  { name: "confirmPassword", label: "Yeni şifre, tekrar", autoComplete: "new-password", minLength: 8 },
];

export default function AccountPage() {
  const { user, shopName } = useShopSession();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (values.newPassword !== values.confirmPassword) return setError("Yeni şifre ile tekrarı aynı değil.");
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) return setError(json.error || "Şifre güncellenemedi.");
      toast.success(json.message || "Şifreniz güncellendi.");
      form.reset();
      // Şifre değişince sunucu bütün oturumları kapatır; kullanıcı ilk tıklamada hata görmesin.
      if (json.reauthRequired) setTimeout(() => (window.location.href = "/login"), 1500);
    } catch {
      setError("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="!max-w-xl">
      <div className="page-head">
        <div>
          <h1>Hesabım</h1>
          {user && <p>{user.fullName}, {roleLabel(user.role)}{shopName ? `, ${shopName}` : ""}. Giriş adresiniz {user.email}.</p>}
        </div>
      </div>
      <form className="panel grid gap-4 p-5" onSubmit={changePassword}>
        <h2 className="text-base font-semibold text-slate-900">Şifre değiştir</h2>
        {FIELDS.map((f) => (
          <label key={f.name} className="form-label">
            {f.label}
            <input type="password" className="field" name={f.name} autoComplete={f.autoComplete} minLength={f.minLength} required />
          </label>
        ))}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <p className="muted">Şifre değişince bütün cihazlardaki oturumlar kapanır ve yeniden giriş yaparsınız.</p>
        <button type="submit" className="primary-btn justify-self-start" disabled={saving}>{saving ? "Kaydediliyor…" : "Şifreyi değiştir"}</button>
      </form>
      <button type="button" className="plain-btn mt-4" onClick={logout}>Oturumu kapat</button>
    </section>
  );
}
