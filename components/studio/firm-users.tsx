"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, errorText, useApi } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { roleLabel } from "@/components/studio/firm-actions";
import { Empty, Field, LoadError, Modal, Skeleton } from "@/components/studio/ui";
import { resolveRolePermissions } from "@/lib/role-permissions";
import type { Firm } from "@/lib/studio-overview";
import { isModuleOn, MODULES } from "@/lib/studio-tenant";

type FirmUser = { id: string; fullName: string; email: string; role: string; isActive: boolean; moduleOverrides: Record<string, boolean> | null };

/** Yönetici rolleri her modülü görür; yalnızca bu roller kısıtlanabilir. */
const LIMITED_ROLES = ["CASHIER", "TECHNICIAN", "ACCOUNTANT"];

export function FirmUsers({ firm }: { firm: Firm }) {
  const { isOwner, saveFirm } = useStudio();
  const users = useApi<{ users: FirmUser[] }>(`/api/studio/customers/${firm.id}/users`);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const roles = resolveRolePermissions(firm.meta.rolePermissions);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      toast.success("Yetki kaydedildi");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const setRole = (role: string, module: string, allowed: boolean) =>
    run(() =>
      saveFirm(firm.id, (fresh) => {
        const list = resolveRolePermissions(fresh.meta.rolePermissions)[role] ?? [];
        return { meta: { rolePermissions: { [role]: allowed ? [...list, module] : list.filter((m) => m !== module) } } };
      }),
    );

  /** Rolün verdiğiyle aynıysa kişiye özel kayıt tutulmaz. */
  const setUser = (user: FirmUser, module: string, allowed: boolean) =>
    run(async () => {
      const moduleOverrides = { ...(user.moduleOverrides ?? {}) };
      if ((roles[user.role] ?? []).includes(module) === allowed) delete moduleOverrides[module];
      else moduleOverrides[module] = allowed;
      await api(`/api/studio/users/${user.id}`, "PATCH", { moduleOverrides });
      await users.reload();
    });

  const box = (checked: boolean, label: string, onChange?: (on: boolean) => void) => (
    <input
      type="checkbox"
      aria-label={label}
      style={{ width: 18, height: 18, accentColor: "var(--blue)" }}
      checked={checked}
      disabled={!isOwner || busy || !onChange}
      onChange={(e) => onChange?.(e.target.checked)}
    />
  );
  const isOn = (module: string) => isModuleOn(firm.meta.modules, module);
  const closed = MODULES.filter((m) => !isOn(m.key)).map((m) => m.label);
  const head = (first: string) => (
    <thead><tr><th>{first}</th>{MODULES.map((m) => <th key={m.key}>{m.label}</th>)}</tr></thead>
  );

  return (
    <>
      <div className="st-line stack" style={{ paddingTop: 0 }}>
        <h2>Kullanıcılar</h2>
        {isOwner && <button className="st-btn" onClick={() => setResetting(true)}>Şifre sıfırla</button>}
      </div>
      {users.error && !users.data ? (
        <LoadError message={users.error} retry={users.reload} />
      ) : !users.data ? (
        <Skeleton rows={3} />
      ) : !users.data.users.length ? (
        <Empty title="Kullanıcı yok">Bu firmanın giriş hesabı açılmamış.</Empty>
      ) : (
        <>
          <p className="st-mut mb-4">İşaretler kişinin gördüğü modülleri gösterir. Değişiklik kişi sayfayı yenilediğinde geçerli olur.{closed.length > 0 && ` Firmada kapalı modül: ${closed.join(", ")}.`}</p>
          <table className="st-table">
            {head("Kişi")}
            <tbody>
              {users.data.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="st-strong">{u.fullName}</span> {!u.isActive && <span className="st-tag">Kapalı</span>}
                    <div className="st-sm st-mut">{roleLabel(u.role)}<br />{u.email}</div>
                  </td>
                  {MODULES.map((m) => {
                    const allowed = u.moduleOverrides?.[m.key] ?? (roles[u.role] ?? []).includes(m.key);
                    return <td key={m.key} data-l={m.label}>{box(allowed && isOn(m.key), `${u.fullName}, ${m.label}`, isOn(m.key) ? (on) => setUser(u, m.key, on) : undefined)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="st-gap">Roller</h2>
      <p className="st-mut mt-1 mb-4">Yönetici ve mağaza yöneticisi bütün modülleri görür.</p>
      <table className="st-table">
        {head("Rol")}
        <tbody>
          {LIMITED_ROLES.map((role) => (
            <tr key={role}>
              <td className="st-strong">{roleLabel(role)}</td>
              {MODULES.map((m) => (
                <td key={m.key} data-l={m.label}>{box((roles[role] ?? []).includes(m.key) && isOn(m.key), `${roleLabel(role)}, ${m.label}`, isOn(m.key) ? (on) => setRole(role, m.key, on) : undefined)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {resetting && <PasswordDialog firm={firm} onClose={() => setResetting(false)} />}
    </>
  );
}

function PasswordDialog({ firm, onClose }: { firm: Firm; onClose: () => void }) {
  const [form, setForm] = useState({ newPassword: "", confirmPassword: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.newPassword !== form.confirmPassword) return setError("İki şifre aynı değil.");
    setBusy(true);
    setError("");
    try {
      await api(`/api/studio/customers/${firm.id}/tenant-admin`, "POST", { action: "RESET_PASSWORD", ...form });
      toast.success("Şifre değişti");
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title="Firma şifresini sıfırla" onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <p className="st-mut mb-4">{firm.email ? `${firm.email} hesabının` : "Firmanın ilk açılan hesabının"} şifresi değişir. Yeni şifreyi firmaya siz iletin.</p>
        <div className="st-grid">
          <Field label="Yeni şifre" hint="En az 6 karakter."><input className="st-input" type="password" autoComplete="new-password" minLength={6} required value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} /></Field>
          <Field label="Yeni şifre, tekrar"><input className="st-input" type="password" autoComplete="new-password" required value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} /></Field>
          <Field label="Gerekçe" hint="İşlem geçmişinde görünür."><input className="st-input" minLength={5} required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Değiştiriliyor" : "Şifreyi değiştir"}</button>
        </div>
      </form>
    </Modal>
  );
}
