"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, errorText, useApi } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { roleLabel } from "@/components/studio/firm-actions";
import { Empty, Field, LoadError, Modal, PageHead, Skeleton } from "@/components/studio/ui";
import { formatDate } from "@/lib/studio-format";

type Member = { id: string; fullName: string; email: string; isActive: boolean; createdAt: string };
type Unassigned = { users: Array<{ id: string; fullName: string; email: string; role: string }>; tenants: Array<{ id: string; fullName: string }> };

export function Team() {
  const { isOwner, me, ask } = useStudio();
  const team = useApi<{ members: Member[] }>(isOwner ? "/api/studio/team" : null);
  const [adding, setAdding] = useState(false);

  if (me && !isOwner) return <section className="st-sheet"><Empty title="Bu bölüm platform sahibine açık" /></section>;

  const toggle = (member: Member) =>
    ask({
      title: member.isActive ? `${member.fullName} girişi kapatılsın mı?` : `${member.fullName} yeniden giriş yapabilsin mi?`,
      body: <p className="st-mut">{member.isActive ? "Kişi Studio'ya giremez. Kaydı silinmez." : "Kişi eski şifresiyle giriş yapar."}</p>,
      confirm: member.isActive ? "Girişi kapat" : "Girişi aç",
      danger: member.isActive,
      run: async () => {
        await api("/api/studio/team", "PATCH", { id: member.id, isActive: !member.isActive });
        await team.reload();
        return member.isActive ? "Giriş kapatıldı" : "Giriş açıldı";
      },
    });

  return (
    <>
      <PageHead title="Ekip">
        <button className="st-btn primary" onClick={() => setAdding(true)}>Kişi ekle</button>
      </PageHead>
      <div className="st-grid st-grid-main">
        <section className="st-sheet">
          <h2>Studio kullanıcıları</h2>
          <p className="st-mut mt-1 mb-2">Ekip üyeleri bütün firmaları görür ama değişiklik yapamaz.</p>
          {me && (
            <div className="st-line">
              <div><p className="st-strong">{me.fullName}</p><p className="st-sm st-mut">{me.email}</p></div>
              <span className="st-tag blue">Platform sahibi</span>
            </div>
          )}
          {team.error && !team.data ? (
            <LoadError message={team.error} retry={team.reload} />
          ) : !team.data ? (
            <Skeleton rows={2} />
          ) : (
            team.data.members.map((m) => (
              <div className="st-line stack" key={m.id}>
                <div>
                  <p className="st-strong">{m.fullName}</p>
                  <p className="st-sm st-mut">{m.email}{m.createdAt && `, ${formatDate(m.createdAt)} tarihinde eklendi`}</p>
                </div>
                <span className={`st-tag ${m.isActive ? "green" : ""}`}>{m.isActive ? "Açık" : "Kapalı"}</span>
                <button className="st-btn" onClick={() => toggle(m)}>{m.isActive ? "Girişi kapat" : "Girişi aç"}</button>
              </div>
            ))
          )}
        </section>
        {isOwner && <UnassignedUsers />}
      </div>
      {adding && <NewMemberDialog onClose={() => setAdding(false)} onSaved={team.reload} />}
    </>
  );
}

function UnassignedUsers() {
  const { ask } = useStudio();
  const state = useApi<Unassigned>("/api/studio/users/tenant-fix");

  async function link(body: unknown) {
    const { message } = await api<{ message: string }>("/api/studio/users/tenant-fix", "POST", body);
    await state.reload();
    return message;
  }

  return (
    <section className="st-sheet">
      <h2>Firmasız hesaplar</h2>
      <p className="st-mut mt-1 mb-2">Bir firmaya bağlı olmayan mağaza kullanıcıları.</p>
      {state.error && !state.data ? (
        <LoadError message={state.error} retry={state.reload} />
      ) : !state.data ? (
        <Skeleton rows={2} />
      ) : !state.data.users.length ? (
        <p>Bütün kullanıcılar bir firmaya bağlı.</p>
      ) : (
        <>
          {state.data.users.map((u) => (
            <div key={u.id} className="st-line stack">
              <div><p className="st-strong">{u.fullName}</p><p className="st-sm st-mut">{u.email}, {roleLabel(u.role)}</p></div>
              <select
                className="st-input"
                style={{ width: 170 }}
                aria-label={`${u.fullName} için firma seç`}
                value=""
                onChange={(e) => {
                  const firm = state.data!.tenants.find((t) => t.id === e.target.value)!;
                  ask({
                    title: `${u.fullName}, ${firm.fullName} firmasına bağlansın mı?`,
                    body: <p className="st-mut">Kişi bu firmanın verilerini rolüne göre görür.</p>,
                    confirm: "Firmaya bağla",
                    run: () => link({ userId: u.id, tenantId: firm.id }),
                  });
                }}
              >
                <option value="" disabled>Firma seçin</option>
                {state.data!.tenants.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select>
            </div>
          ))}
          <button
            className="st-btn mt-3"
            onClick={() =>
              ask({
                title: "E-postaya göre eşleştirilsin mi?",
                body: <p className="st-mut">E-postası bir firmanın e-postasıyla aynı olan hesaplar o firmaya bağlanır.</p>,
                confirm: "Eşleştir",
                run: () => link({ auto: true }),
              })
            }
          >
            E-postaya göre eşleştir
          </button>
        </>
      )}
    </section>
  );
}

function NewMemberDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/studio/team", "POST", form);
      await onSaved();
      toast.success("Ekip üyesi eklendi");
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title="Ekibe kişi ekle" onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <div className="st-grid">
          <Field label="Ad soyad"><input className="st-input" required minLength={3} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="E-posta"><input className="st-input" type="email" required autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Şifre" hint="En az 8 karakter. Kişiye siz iletin."><input className="st-input" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Ekleniyor" : "Kişiyi ekle"}</button>
        </div>
      </form>
    </Modal>
  );
}
