"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorText, useApi } from "@/components/studio/client";
import { useStudio } from "@/components/studio/context";
import { useCollect } from "@/components/studio/firm-actions";
import { Empty, Field, LoadError, Modal, Money, PageHead, Skeleton } from "@/components/studio/ui";
import { openCharges } from "@/lib/studio-finance";
import { formatDate, formatMoney, relativeDay } from "@/lib/studio-format";

type Report = {
  renewalSuggestions: Array<{ tenantId: string; tenantName: string; plan: string; licenseEnd: string; remainingDays: number; suggestedAmount: number }>;
  monthly: Array<{ month: string; charges: number; collections: number }>;
};
type Expense = { id: string; category: string; description: string; amount: number; date: string };

const monthShort = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("tr-TR", { month: "long", timeZone: "UTC" });

const GROUPS = [
  { title: "Gecikti", match: (d: number) => d < 0 },
  { title: "7 gün içinde", match: (d: number) => d >= 0 && d <= 7 },
  { title: "30 gün içinde", match: (d: number) => d > 7 && d <= 30 },
  { title: "Daha sonra", match: (d: number) => d > 30 },
];

export function Billing() {
  const { firms, today, isOwner } = useStudio();
  const report = useApi<Report>("/api/studio/reports");
  const collect = useCollect();

  const charges = (firms.data ?? [])
    .flatMap((f) => openCharges(f.meta.billingLedger, today).map((c) => ({ ...c, firmId: f.id, firmName: f.fullName })))
    .sort((a, b) => a.due.localeCompare(b.due));
  const late = charges.filter((c) => c.overdue);
  const lateSum = late.reduce((sum, c) => sum + c.remaining, 0);
  const lateFirms = new Set(late.map((c) => c.firmId)).size;

  return (
    <>
      <PageHead
        title={!firms.data ? "Finans" : late.length ? `${formatMoney(lateSum)} gecikti` : "Geciken ödeme yok"}
        sub={firms.data && (late.length ? `${lateFirms} firmada ${late.length} ödeme` : charges.length ? `${charges.length} ödemenin vadesi gelmedi` : "Bütün borçlar kapandı")}
      />
      <div className="st-grid st-grid-main">
        <div className="st-grid">
          <section className="st-sheet">
            <h2>Alacaklar</h2>
            {firms.error && !firms.data ? (
              <LoadError message={firms.error} retry={firms.reload} />
            ) : !firms.data ? (
              <Skeleton />
            ) : !charges.length ? (
              <Empty title="Ödenmemiş borç yok">Lisans uzattığınızda veya firmaya borç yazdığınızda burada görünür.</Empty>
            ) : (
              GROUPS.map((group) => {
                const rows = charges.filter((c) => group.match(c.daysToDue));
                if (!rows.length) return null;
                return (
                  <div key={group.title} className="mt-5">
                    <h3 className="st-mut">{group.title}, {formatMoney(rows.reduce((sum, c) => sum + c.remaining, 0))}</h3>
                    {rows.map((c) => (
                      <div className="st-line stack" key={`${c.firmId}-${c.id}`}>
                        <div>
                          <Link className="st-strong" href={`/studio/portfolio/${c.firmId}?sekme=finans`}>{c.firmName}</Link>
                          <p className="st-sm st-mut">{c.description || "Açıklamasız borç"}</p>
                          <p className={`st-sm ${c.overdue ? "st-red" : "st-mut"}`}>
                            {c.overdue ? `${-c.daysToDue} gün gecikti` : `Vade ${formatDate(c.due)}`}
                          </p>
                        </div>
                        <span className="st-strong"><Money amount={c.remaining} /></span>
                        {isOwner && <button className="st-btn" onClick={() => collect(c.firmId, c.firmName, c, report.reload)}>Ödendi yap</button>}
                      </div>
                    ))}
                  </div>
                );
              })
            )}
          </section>
          <section className="st-sheet">
            <h2>Son 6 ay</h2>
            {report.error && !report.data ? <LoadError message={report.error} retry={report.reload} /> : !report.data ? <Skeleton rows={3} /> : <Months months={report.data.monthly} />}
          </section>
        </div>
        <div className="st-grid">
          <section className="st-sheet">
            <h2>Yaklaşan yenilemeler</h2>
            {report.error && !report.data ? (
              <LoadError message={report.error} retry={report.reload} />
            ) : !report.data ? (
              <Skeleton rows={3} />
            ) : !report.data.renewalSuggestions.length ? (
              <p className="st-mut mt-2">30 gün içinde elle yenilenecek lisans yok. Aboneliği olan firmalar kendiliğinden yenilenir.</p>
            ) : (
              report.data.renewalSuggestions.map((r) => (
                <div className="st-line" key={r.tenantId}>
                  <div>
                    <Link className="st-strong" href={`/studio/portfolio/${r.tenantId}`}>{r.tenantName}</Link>
                    <p className={`st-sm ${r.remainingDays < 0 ? "st-red" : "st-mut"}`}>{formatDate(r.licenseEnd)}, {relativeDay(today, r.licenseEnd)}</p>
                  </div>
                  {r.suggestedAmount > 0 ? <Money amount={r.suggestedAmount} /> : <span className="st-sm st-mut">Plan seçilmedi</span>}
                </div>
              ))
            )}
          </section>
          <Expenses />
          <section className="st-sheet">
            <h2>Raporlar</h2>
            {[["due", "Alacaklar"], ["renewal", "Yenilemeler"], ["monthly", "Aylık gelir"]].map(([type, label]) => (
              <div className="st-line" key={type}>
                <span>{label}</span>
                <a className="st-btn" href={`/api/studio/reports?format=csv&type=${type}`} download aria-label={`${label}, Excel için CSV indir`}>CSV</a>
                <a className="st-btn" href={`/api/studio/reports?format=pdf&type=${type}`} download aria-label={`${label}, PDF indir`}>PDF</a>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}

function Months({ months }: { months: Report["monthly"] }) {
  const top = Math.max(1, ...months.flatMap((m) => [m.charges, m.collections]));
  const name = (month: string) => monthLong.format(new Date(`${month}-01`));
  return (
    <>
      <div className="st-key mt-3" style={{ marginLeft: 0 }}>
        <span><i style={{ background: "var(--blue-m)" }} />Yazılan borç</span>
        <span><i style={{ background: "var(--blue)" }} />Tahsilat</span>
      </div>
      <div className="st-bars" aria-hidden="true">
        {months.map((m) => (
          <div key={m.month}>
            <i className="soft" style={{ height: `${(m.charges / top) * 100}%` }} title={`${name(m.month)} borç ${formatMoney(m.charges)}`} />
            <i style={{ height: `${(m.collections / top) * 100}%` }} title={`${name(m.month)} tahsilat ${formatMoney(m.collections)}`} />
          </div>
        ))}
      </div>
      <div className="st-bars st-sm st-mut" style={{ height: "auto", margin: 0 }} aria-hidden="true">
        {months.map((m) => <div key={m.month} style={{ justifyContent: "center" }}>{monthShort.format(new Date(`${m.month}-01`))}</div>)}
      </div>
      <table className="st-table mt-4">
        <thead><tr><th>Ay</th><th className="r">Yazılan borç</th><th className="r">Tahsilat</th></tr></thead>
        <tbody>
          {[...months].reverse().map((m) => (
            <tr key={m.month}>
              <td>{name(m.month)}</td>
              <td className="r" data-l="Yazılan borç"><Money amount={m.charges} /></td>
              <td className="r" data-l="Tahsilat"><Money amount={m.collections} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const EXPENSE_CATEGORIES = ["Altyapı ve sunucu", "Personel", "Pazarlama ve reklam", "Ofis ve diğer"];
/** Eski panelin yazdığı kategori adları. */
const OLD_CATEGORY: Record<string, string> = {
  "Altyapi/Sunucu": "Altyapı ve sunucu",
  "Altyapı/Sunucu": "Altyapı ve sunucu",
  "Personel Maaşları": "Personel",
  "Pazarlama/Reklam": "Pazarlama ve reklam",
  "Ofis/Diğer": "Ofis ve diğer",
};
const categoryName = (c: string) => OLD_CATEGORY[c] ?? c;

function Expenses() {
  const { isOwner, today } = useStudio();
  const expenses = useApi<Expense[]>("/api/studio/expenses");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [editing, setEditing] = useState<Partial<Expense> | null>(null);
  const rows = (expenses.data ?? []).filter((e) => e.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section className="st-sheet">
      <div className="st-line" style={{ paddingTop: 0 }}>
        <h2>Giderler</h2>
        {isOwner && <button className="st-btn" onClick={() => setEditing({ date: today, category: EXPENSE_CATEGORIES[0] })}>Gider ekle</button>}
      </div>
      <input className="st-input" type="month" aria-label="Gider ayı" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      {expenses.error && !expenses.data ? (
        <LoadError message={expenses.error} retry={expenses.reload} />
      ) : !expenses.data ? (
        <Skeleton rows={3} />
      ) : !rows.length ? (
        <p className="st-mut mt-3">{monthLong.format(new Date(`${month}-01`))} ayında gider kaydı yok.</p>
      ) : (
        <>
          {rows.map((e) => (
            <div className="st-line" key={e.id}>
              <div><p>{e.description}</p><p className="st-sm st-mut">{categoryName(e.category)}, {formatDate(e.date)}</p></div>
              <Money amount={e.amount} />
              {isOwner && <button className="st-btn plain" aria-label={`${e.description} giderini düzenle`} onClick={() => setEditing(e)}>Düzenle</button>}
            </div>
          ))}
          <div className="st-line st-strong"><span>Toplam</span><Money amount={rows.reduce((sum, e) => sum + e.amount, 0)} /></div>
        </>
      )}
      {editing && <ExpenseDialog expense={editing} onClose={() => setEditing(null)} onSaved={expenses.reload} />}
    </section>
  );
}

function ExpenseDialog({ expense, onClose, onSaved }: { expense: Partial<Expense>; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({
    category: categoryName(expense.category ?? EXPENSE_CATEGORIES[0]),
    description: expense.description ?? "",
    amount: expense.amount === undefined ? "" : String(expense.amount),
    date: expense.date ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const categories = EXPENSE_CATEGORIES.includes(form.category) ? EXPENSE_CATEGORIES : [form.category, ...EXPENSE_CATEGORIES];

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      await onSaved();
      toast.success(message);
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Modal title={expense.id ? "Gideri düzenle" : "Gider ekle"} onClose={onClose} busy={busy}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => api("/api/studio/expenses", "POST", { ...form, amount: Number(form.amount), ...(expense.id ? { id: expense.id } : {}) }), "Gider kaydedildi");
        }}
      >
        <div className="st-form">
          <Field label="Açıklama" wide><input className="st-input" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Tutar (TL)"><input className="st-input" type="number" min={0} step="any" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Tarih"><input className="st-input" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Tür" wide>
            <select className="st-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        {error && <p className="st-err" role="alert">{error}</p>}
        <div className="st-acts">
          {expense.id && (
            <button type="button" className="st-btn plain warn mr-auto" disabled={busy} onClick={() => run(() => api(`/api/studio/expenses?id=${expense.id}`, "DELETE"), "Gider silindi")}>Gideri sil</button>
          )}
          <button type="button" className="st-btn" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="st-btn primary" disabled={busy}>{busy ? "Kaydediliyor" : "Kaydet"}</button>
        </div>
      </form>
    </Modal>
  );
}
