"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type Expense = {
  id: string;
  transactionNo: string;
  type: "EXPENSE";
  paymentMethod: "CASH" | "CREDIT_CARD" | "ON_ACCOUNT";
  totalAmount: number;
  note: string | null;
  createdAt: string;
  branchId: string | null;
  branch?: { id: string; name: string } | null;
};

type Branch = { id: string; name: string };
type BankAccount = { id: string; name: string; balance: number };

const DEFAULT_EXPENSE_TYPES = ["Kira", "Fatura", "Maaş", "Mal Alımı", "Diğer"];

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [banks, setBanks] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [expenseTypes, setExpenseTypes] = useState<string[]>(DEFAULT_EXPENSE_TYPES);
  const [newExpenseType, setNewExpenseType] = useState("");

  const [formCategory, setFormCategory] = useState(DEFAULT_EXPENSE_TYPES[0]);
  const [formAmount, setFormAmount] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formPaymentMethod, setFormPaymentMethod] = useState<"CASH" | "CREDIT_CARD" | "ON_ACCOUNT">("CASH");
  const [formBranchId, setFormBranchId] = useState("");
  const [formBankAccountId, setFormBankAccountId] = useState("");

  const [filterCategory, setFilterCategory] = useState("All");
  const [filterBranch, setFilterBranch] = useState("All");

  function parseExpenseDetails(noteStr: string | null) {
    if (!noteStr) return { category: "Diğer", details: "" };
    const match = noteStr.match(/^\[Kategori:\s*([^\]]+)\]\s*(.*)$/i);
    if (match) return { category: match[1].trim(), details: match[2].trim() };
    return { category: "Diğer", details: noteStr };
  }

  async function fetchData() {
    setLoading(true);
    try {
      const [expRes, branchRes, bankRes, settingsRes] = await Promise.all([
        fetch("/api/expenses"),
        fetch("/api/branches"),
        fetch("/api/banks").catch(() => null),
        fetch("/api/settings").catch(() => null),
      ]);
      const expJson = await expRes.json();
      setExpenses(Array.isArray(expJson) ? expJson : []);

      if (branchRes.ok) {
        const bJson = await branchRes.json();
        setBranches(Array.isArray(bJson) ? bJson : []);
        if ((bJson || []).length && !formBranchId) setFormBranchId(bJson[0].id);
      }

      if (bankRes && bankRes.ok) {
        const bankJson = await bankRes.json();
        setBanks(Array.isArray(bankJson) ? bankJson : []);
      }

      if (settingsRes && settingsRes.ok) {
        const s = await settingsRes.json();
        const settings = s.data || s;
        if (Array.isArray(settings?.expenseTypes) && settings.expenseTypes.length > 0) {
          setExpenseTypes(settings.expenseTypes);
          setFormCategory(settings.expenseTypes[0]);
        }
      }
    } catch {
      toast.error("Gider verileri yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void fetchData(); }, []);

  async function addExpenseType() {
    const name = newExpenseType.trim();
    if (!name) return;
    if (expenseTypes.some((x) => x.toLowerCase() === name.toLowerCase())) {
      toast.error("Bu gider tipi zaten var.");
      return;
    }
    const next = [...expenseTypes, name];
    try {
      const sRes = await fetch("/api/settings");
      const sJson = await sRes.json();
      const current = sJson.data || sJson;
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...current, expenseTypes: next }),
      });
      if (!res.ok) throw new Error();
      setExpenseTypes(next);
      setFormCategory(name);
      setNewExpenseType("");
      toast.success("Gider tipi eklendi.");
    } catch {
      toast.error("Gider tipi kaydedilemedi.");
    }
  }

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(formAmount || 0);
    if (amount <= 0) return toast.error("Geçerli tutar girin.");

    try {
      const note = `[Kategori: ${formCategory}] ${formNote}`.trim();
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          totalAmount: amount,
          paymentMethod: formPaymentMethod,
          note,
          branchId: formBranchId || null,
          bankAccountId: formPaymentMethod !== "ON_ACCOUNT" && formBankAccountId ? formBankAccountId : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kayıt başarısız");
      toast.success("Gider eklendi.");
      setShowAddModal(false);
      setFormAmount("");
      setFormNote("");
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kayıt başarısız");
    }
  }

  const filtered = useMemo(() => {
    return expenses.filter((exp) => {
      const { category } = parseExpenseDetails(exp.note);
      const okCategory = filterCategory === "All" || category.toLowerCase() === filterCategory.toLowerCase();
      const okBranch = filterBranch === "All" || (exp.branchId || "") === filterBranch;
      return okCategory && okBranch;
    });
  }, [expenses, filterCategory, filterBranch]);

  const totalFiltered = useMemo(() => filtered.reduce((sum, e) => sum + Number(e.totalAmount || 0), 0), [filtered]);
  const paymentLabel: Record<Expense["paymentMethod"], string> = { CASH: "Nakit", CREDIT_CARD: "Kredi Kartı", ON_ACCOUNT: "Cari" };
  const paymentBadgeClass: Record<Expense["paymentMethod"], string> = {
    CASH: "bg-emerald-50 text-emerald-700 border-emerald-200",
    CREDIT_CARD: "bg-blue-50 text-blue-700 border-blue-200",
    ON_ACCOUNT: "bg-amber-50 text-amber-700 border-amber-200",
  };

  return (
    <section className="space-y-5">
      <div className="page-head">
        <div>
          <h1>Giderler</h1>
          <p>İşletme giderleri, türüne ve şubesine göre.</p>
        </div>
        <button type="button" onClick={() => setShowAddModal(true)} className="primary-btn">
          Yeni gider
        </button>
      </div>

            <dl className="panel grid grid-cols-2 gap-5 p-5 sm:grid-cols-3">
        <div className="figure small">
          <dt>Listelenen giderler</dt>
          <dd>{totalFiltered.toLocaleString("tr-TR")} TL</dd>
        </div>
        <div className="figure small">
          <dt>Kayıt</dt>
          <dd>{filtered.length}</dd>
        </div>
        <div className="figure small">
          <dt>Gider türü</dt>
          <dd>{expenseTypes.length}</dd>
        </div>
      </dl>

      <div className="panel p-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-500">Kategori Filtresi</label>
          <select className="field w-44" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
            <option value="All">Tüm Kategoriler</option>
            {expenseTypes.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-500">Şube</label>
          <select className="field w-44" value={filterBranch} onChange={(e) => setFilterBranch(e.target.value)}>
            <option value="All">Tüm Şubeler</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>

      <div className="panel overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-sm">Yükleniyor...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-box">Kayıt bulunamadı.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full">
              <thead>
                <tr>
                  <th className="text-xs">No</th>
                  <th className="text-xs">Kategori</th>
                  <th className="text-xs">Açıklama</th>
                  <th className="text-xs">Şube</th>
                  <th className="text-xs">Ödeme</th>
                  <th className="text-xs">Tarih</th>
                  <th className="text-xs">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => {
                  const d = parseExpenseDetails(e.note);
                  return (
                    <tr key={e.id}>
                      <td className="text-xs tabular-nums text-slate-600">{e.transactionNo}</td>
                      <td className="text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold">{d.category}</span>
                      </td>
                      <td className="text-xs text-slate-600 max-w-[240px] truncate" title={d.details || undefined}>{d.details || "-"}</td>
                      <td className="text-xs text-slate-600 font-semibold">{branches.find((b) => b.id === e.branchId)?.name || "-"}</td>
                      <td className="text-xs">
                        <span className={`px-2 py-0.5 rounded-full border text-xs font-bold ${paymentBadgeClass[e.paymentMethod]}`}>
                          {paymentLabel[e.paymentMethod]}
                        </span>
                      </td>
                      <td className="text-xs text-slate-600 whitespace-nowrap tabular-nums">{new Date(e.createdAt).toLocaleString("tr-TR")}</td>
                      <td className="text-xs font-bold text-slate-900 tabular-nums">{Number(e.totalAmount).toLocaleString("tr-TR")} TL</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => setShowAddModal(false)}>
          <form
            onSubmit={addExpense}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">Yeni Gider</h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600 ">Kategori</label>
                <select className="field" value={formCategory} onChange={(e) => setFormCategory(e.target.value)}>
                  {expenseTypes.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600 ">Tutar (TL)</label>
                <input className="field" type="number" min={0.01} step="0.01" value={formAmount} onChange={(e) => setFormAmount(e.target.value)} placeholder="0.00" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600 ">Ödeme Yöntemi</label>
                <select className="field" value={formPaymentMethod} onChange={(e) => setFormPaymentMethod(e.target.value as any)}>
                  <option value="CASH">Nakit</option>
                  <option value="CREDIT_CARD">Kredi Kartı</option>
                  <option value="ON_ACCOUNT">Cari</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600 ">Şube</label>
                <select className="field" value={formBranchId} onChange={(e) => setFormBranchId(e.target.value)}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            </div>

            {formPaymentMethod !== "ON_ACCOUNT" && (
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-600 ">Ödenen Kasa/Banka (İsteğe Bağlı)</label>
                <select className="field" value={formBankAccountId} onChange={(e) => setFormBankAccountId(e.target.value)}>
                  <option value="">Seçiniz... (bakiye düşülmez)</option>
                  {banks.map((b) => <option key={b.id} value={b.id}>{b.name} ({Number(b.balance).toLocaleString("tr-TR")} TL)</option>)}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600 ">Açıklama</label>
              <input className="field" value={formNote} onChange={(e) => setFormNote(e.target.value)} placeholder="Açıklama" />
            </div>

            <div className="space-y-1 rounded-xl border border-dashed border-slate-200 p-3">
              <label className="block text-xs font-bold text-slate-500">Yeni Gider Tipi Ekle</label>
              <div className="flex gap-2">
                <input className="field" value={newExpenseType} onChange={(e) => setNewExpenseType(e.target.value)} placeholder="Örn: Kargo" />
                <button type="button" onClick={addExpenseType} className="px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 whitespace-nowrap">
                  Ekle
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
                Vazgeç
              </button>
              <button type="submit" className="primary-btn text-sm py-2 px-5">
                Kaydet
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
