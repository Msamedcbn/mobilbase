"use client";

import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { recordStatusLabel } from "@/lib/shop-labels";
import CustomerQuickAddModal from "@/components/customer-quick-add-modal";

type Customer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  notes: string | null;
  creditLimit?: number;
};

type AccountEntry = {
  id: string;
  customerId: string;
  type: "DEBIT" | "CREDIT";
  amount: number | string;
  description: string | null;
  createdAt: string;
  customer?: Customer;
};

type BankAccount = {
  id: string;
  name: string;
  balance: number | string;
};

type CustomerHistoryResult = {
  customer: Customer;
  summary: {
    totalDebit: number;
    totalCredit: number;
    netBalance: number;
    repairCount: number;
    transactionCount: number;
    deviceCount: number;
  };
  timeline: Array<{
    id: string;
    date: string;
    kind: "ACCOUNT_ENTRY" | "REPAIR" | "TRANSACTION" | "INVOICE";
    title: string;
    amount: number | null;
    direction: "IN" | "OUT" | null;
    detail: string | null;
    status: string | null;
  }>;
};

export default function CustomersVeresiyePage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [ledger, setLedger] = useState<AccountEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [banks, setBanks] = useState<BankAccount[]>([]);
  const [bankAccountId, setBankAccountId] = useState("");
  const [settings, setSettings] = useState<any>(null);
  const [balanceFilter, setBalanceFilter] = useState<"ALL" | "RECEIVABLE" | "PAYABLE">("ALL");

  // Modals state
  const [isLimitModalOpen, setIsLimitModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [newLimitValue, setNewLimitValue] = useState("");

  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [entryCustomerId, setEntryCustomerId] = useState("");
  const [entryType, setEntryType] = useState<"DEBIT" | "CREDIT">("DEBIT");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryDesc, setEntryDesc] = useState("");

  // Add Customer modal state
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);

  // Customer history search state
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyResults, setHistoryResults] = useState<CustomerHistoryResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [custRes, ledgRes, bankRes, settingsRes] = await Promise.all([
        fetch("/api/customers"),
        fetch("/api/account-entries"),
        fetch("/api/banks"),
        fetch("/api/settings").catch(() => null),
      ]);

      if (custRes.ok && ledgRes.ok && bankRes.ok) {
        const custData = await custRes.json();
        const ledgData = await ledgRes.json();
        const bankData = await bankRes.json();
        // Extract inner array if enveloped
        const loadedCustomers = custData.data || custData;
        setCustomers(loadedCustomers);
        setLedger(ledgData.data || ledgData);
        const loadedBanks = bankData.data || bankData || [];
        setBanks(loadedBanks);
      } else {
        toast.error("Veriler yüklenirken hata oluştu.");
      }

      if (settingsRes && settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData.data || settingsData || null);
      }
    } catch {
      toast.error("Sunucu bağlantı hatası.");
    } finally {
      setLoading(false);
    }
  };

  // Helper: Calculate net balance for a customer (DEBIT - CREDIT)
  const getCustomerBalance = (customerId: string) => {
    return ledger
      .filter((e) => e.customerId === customerId)
      .reduce((sum, entry) => {
        const amt = Number(entry.amount);
        return sum + (entry.type === "DEBIT" ? amt : -amt);
      }, 0);
  };

  // Filtered customer list
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const term = search.toLocaleLowerCase("tr-TR").trim();
      const baseMatch = (
        c.fullName.toLocaleLowerCase("tr-TR").includes(term) ||
        c.phone.includes(term) ||
        (c.email && c.email.toLowerCase().includes(term))
      );
      if (!baseMatch) return false;
      const bal = getCustomerBalance(c.id);
      if (balanceFilter === "RECEIVABLE") return bal > 0;
      if (balanceFilter === "PAYABLE") return bal < 0;
      return true;
    });
  }, [customers, search, balanceFilter, ledger]);

  const totalOnAccountSales = useMemo(
    () => ledger.filter((x) => x.type === "DEBIT").reduce((sum, x) => sum + Number(x.amount), 0),
    [ledger],
  );
  const totalOnAccountCollections = useMemo(
    () => ledger.filter((x) => x.type === "CREDIT").reduce((sum, x) => sum + Number(x.amount), 0),
    [ledger],
  );
  const netBalance = useMemo(() => totalOnAccountSales - totalOnAccountCollections, [totalOnAccountSales, totalOnAccountCollections]);

  const handleUpdateLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;

    const limit = Number(newLimitValue);
    if (isNaN(limit) || limit < 0) {
      toast.error("Geçersiz limit değeri.");
      return;
    }

    try {
      const res = await fetch(`/api/customers/${selectedCustomer.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creditLimit: limit }),
      });

      if (res.ok) {
        toast.success("Limit güncellendi.");
        setIsLimitModalOpen(false);
        fetchData();
      } else {
        toast.error("Limit güncellenemedi.");
      }
    } catch {
      toast.error("İşlem başarısız.");
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryCustomerId) {
      toast.error("Lütfen müşteri seçin.");
      return;
    }

    const amt = Number(entryAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Geçersiz tutar değeri.");
      return;
    }

    // Limit Validation for DEBIT entry
    if (entryType === "DEBIT") {
      const cust = customers.find((c) => c.id === entryCustomerId);
      if (cust) {
        const currentBal = getCustomerBalance(entryCustomerId);
        const limit = cust.creditLimit ?? 0;
        if (currentBal + amt > limit) {
          toast.error(`Veresiye limiti ${limit.toLocaleString("tr-TR")} TL. Bu tutarla borç ${(currentBal + amt).toLocaleString("tr-TR")} TL olur. Önce limiti yükseltin.`);
          return;
        }
      }
    }

    try {
      const res = await fetch("/api/account-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: entryCustomerId,
          type: entryType,
          amount: amt,
          description: entryDesc,
          bankAccountId: bankAccountId || undefined,
        }),
      });

      if (res.ok) {
        toast.success("Kaydedildi.");
        setIsEntryModalOpen(false);
        setEntryAmount("");
        setEntryDesc("");
        fetchData();
      } else {
        toast.error("Kaydedilemedi. Yeniden deneyin.");
      }
    } catch {
      toast.error("İşlem başarısız.");
    }
  };

  const handleCustomerHistorySearch = async (presetQuery?: string) => {
    const q = (presetQuery ?? historyQuery).trim();
    if (q.length < 2) {
      toast.warning("Müşteri adı için en az 2 karakter girin.");
      return;
    }
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/customers/history?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Müşteri geçmişi getirilemedi.");
      setHistoryResults(Array.isArray(data.items) ? data.items : []);
      if (!data.items?.length) toast.info("Aramaya uygun müşteri bulunamadı.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Müşteri geçmişi getirilemedi.");
    } finally {
      setHistoryLoading(false);
    }
  };

  const viewCustomerHistory = (c: Customer) => {
    setHistoryQuery(c.fullName);
    void handleCustomerHistorySearch(c.fullName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sendWhatsAppReminder = (cust: Customer) => {
    const balance = getCustomerBalance(cust.id);
    if (balance <= 0) {
      toast.error("Müşterinin borç bakiyesi bulunmuyor.");
      return;
    }

    if (!settings || !settings.whatsappEnabled || !settings.whatsappNumber) {
      toast.error("WhatsApp kapalı. Ayarlar'dan numaranızı ekleyip açın.");
      return;
    }

    const defaultTpl = "Sayın {ad_soyad}, cari hesabınızdaki güncel borç bakiyeniz {bakiye} TL'dir. Ödemenizi en kısa sürede yapmanızı rica ederiz. İyi çalışmalar.";
    let message = settings.veresiyeTemplate || defaultTpl;

    const balanceStr = balance.toLocaleString("tr-TR", { minimumFractionDigits: 2 });
    message = message
      .replace(/{ad_soyad}/g, cust.fullName)
      .replace(/{bakiye}/g, balanceStr);

    const cleanPhone = cust.phone.replace(/\D/g, "");
    const formattedPhone = cleanPhone.startsWith("90") ? cleanPhone : cleanPhone.startsWith("0") ? "90" + cleanPhone.slice(1) : "90" + cleanPhone;
    const url = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  const openEntry = (type: "DEBIT" | "CREDIT", customerId = "", amount = "") => {
    setEntryCustomerId(customerId);
    setEntryType(type);
    setEntryAmount(amount);
    setEntryDesc("");
    // Veresiye vermek kasadan para çıkarmaz; hesap yalnız tahsilatta hazır seçilir.
    setBankAccountId(type === "CREDIT" ? banks[0]?.id ?? "" : "");
    setIsEntryModalOpen(true);
  };

  return (
    <section className="space-y-5">
      <div className="page-head">
        <div>
          <h1>Müşteriler ve Veresiye</h1>
          <p>Müşteri listesi, veresiye borçları ve tahsilatlar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="plain-btn" disabled={customers.length === 0} onClick={() => openEntry("DEBIT")}>Borç ekle</button>
          <button type="button" className="plain-btn" disabled={customers.length === 0} onClick={() => openEntry("CREDIT")}>Tahsilat al</button>
          <button type="button" className="primary-btn" onClick={() => setIsAddCustomerModalOpen(true)}>Yeni müşteri</button>
        </div>
      </div>

      <dl className="panel grid grid-cols-2 gap-5 p-5 lg:grid-cols-4">
        <div className="figure small">
          <dt>Kalan veresiye alacağı</dt>
          <dd>{netBalance.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</dd>
        </div>
        <div className="figure small">
          <dt>Veresiye satış</dt>
          <dd>{totalOnAccountSales.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</dd>
        </div>
        <div className="figure small">
          <dt>Tahsil edilen</dt>
          <dd>{totalOnAccountCollections.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</dd>
        </div>
        <div className="figure small">
          <dt>Müşteri</dt>
          <dd>{customers.length}</dd>
        </div>
      </dl>

      {/* Customer store-history search */}
      <div className="panel bg-white border border-slate-200 rounded-xl p-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void handleCustomerHistorySearch(); }}>
          <label className="form-label w-full sm:w-80">
            Müşterinin bütün geçmişi
            <input className="field" placeholder="Ad ya da telefon" value={historyQuery} onChange={(e) => setHistoryQuery(e.target.value)} />
          </label>
          <button className="plain-btn" disabled={historyLoading}>{historyLoading ? "Aranıyor…" : "Geçmişi göster"}</button>
          {historyResults.length > 0 && (
            <button type="button" className="text-link" onClick={() => { setHistoryResults([]); setHistoryQuery(""); }}>Kapat</button>
          )}
        </form>

        {historyResults.length > 0 && (
          <div className="mt-4 grid gap-3">
            {historyResults.map((item) => (
              <div key={item.customer.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-slate-900">{item.customer.fullName}</strong>
                    <div className="text-xs text-slate-600">{item.customer.phone}</div>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    Borç: <strong className="text-rose-600">{Number(item.summary.totalDebit).toLocaleString("tr-TR")} TL</strong>
                    {", "}Tahsilat: <strong className="text-emerald-600">{Number(item.summary.totalCredit).toLocaleString("tr-TR")} TL</strong>
                    {", "}Net: <strong>{Number(item.summary.netBalance).toLocaleString("tr-TR")} TL</strong>
                  </div>
                </div>

                <div className="mt-2 text-xs text-slate-600">
                  Tamir: {item.summary.repairCount}, işlem: {item.summary.transactionCount}, cihaz: {item.summary.deviceCount}
                </div>

                {item.timeline.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">Bu müşteri için mağaza hareketi bulunamadı.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600 ">
                          <th className="py-2 pr-3">Tarih</th>
                                                    <th className="py-2 pr-3">Açıklama</th>
                          <th className="py-2 pr-3 text-right">Tutar</th>
                          <th className="py-2">Durum</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {item.timeline.slice(0, 20).map((row) => (
                          <tr key={row.id}>
                            <td className="py-2 pr-3 text-slate-600">{new Date(row.date).toLocaleString("tr-TR")}</td>
                                                        <td className="py-2 pr-3">{row.title}{row.detail ? `: ${row.detail}` : ""}</td>
                            <td className={`py-2 pr-3 text-right tabular-nums font-bold ${row.direction === "IN" ? "text-emerald-600" : row.direction === "OUT" ? "text-rose-600" : ""}`}>
                              {row.amount == null ? "-" : `${Number(row.amount).toLocaleString("tr-TR")} TL`}
                            </td>
                            <td className="py-2">{recordStatusLabel(row.status) || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      

      <div className="panel">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input className="field" aria-label="Müşteri ara" placeholder="Ad, telefon ya da e-posta" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="segments" role="group" aria-label="Bakiye">
            <button type="button" aria-pressed={balanceFilter === "ALL"} onClick={() => setBalanceFilter("ALL")}>Tümü</button>
            <button type="button" aria-pressed={balanceFilter === "RECEIVABLE"} onClick={() => setBalanceFilter("RECEIVABLE")}>Borçlu</button>
            <button type="button" aria-pressed={balanceFilter === "PAYABLE"} onClick={() => setBalanceFilter("PAYABLE")}>Bizden alacaklı</button>
          </div>
        </div>
        {loading && customers.length === 0 ? (
          <div className="empty-box" aria-live="polite">Müşteriler yükleniyor…</div>
        ) : filteredCustomers.length === 0 ? (
          <div className="empty-box">{customers.length === 0 ? "Henüz müşteri yok. Yeni müşteri düğmesiyle ekleyin." : "Bu aramaya uyan müşteri yok."}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Müşteri</th>
                  <th className="!text-right">Bakiye</th>
                  <th className="!text-right">Veresiye limiti</th>
                  <th><span className="sr-only">İşlemler</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((c) => {
                  const bal = getCustomerBalance(c.id);
                  const limit = c.creditLimit ?? 0;
                  return (
                    <tr key={c.id}>
                      <td className="min-w-[180px]">
                        <strong className="block font-semibold text-slate-900">{c.fullName}</strong>
                        <span className="text-sm tabular-nums text-slate-600">{c.phone}</span>
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        <span className={bal === 0 ? "text-slate-600" : "font-semibold text-slate-900"}>{Math.abs(bal).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</span>
                        {bal !== 0 && <span className="block text-sm text-slate-600">{bal > 0 ? "borcu var" : "bizden alacaklı"}</span>}
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        <button type="button" className="text-link" aria-label={`${c.fullName} veresiye limitini değiştir`} onClick={() => { setSelectedCustomer(c); setNewLimitValue(limit.toString()); setIsLimitModalOpen(true); }}>
                          {limit > 0 ? `${limit.toLocaleString("tr-TR")} TL` : "Limit ver"}
                        </button>
                        {bal > limit && <span className="block text-sm text-red-700">{(bal - limit).toLocaleString("tr-TR")} TL aşıldı</span>}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button type="button" className="row-btn" onClick={() => openEntry("DEBIT", c.id)}>Borç ekle</button>
                          <button type="button" className="row-btn" onClick={() => openEntry("CREDIT", c.id, bal > 0 ? String(bal) : "")}>Tahsilat al</button>
                          <button type="button" className="row-btn" onClick={() => viewCustomerHistory(c)}>Geçmiş</button>
                          {bal > 0 && <button type="button" className="row-btn" onClick={() => sendWhatsAppReminder(c)}>WhatsApp&apos;tan hatırlat</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <h2 className="panel-title px-4 pt-4">Son veresiye hareketleri</h2>
        {ledger.length === 0 ? (
          <div className="empty-box">{loading ? "Yükleniyor…" : "Henüz veresiye ya da tahsilat yok."}</div>
        ) : (
          <div className="mt-3 max-h-[480px] overflow-auto">
            <table className="data-table">
              <thead>
                <tr><th>Tarih</th><th>Müşteri</th><th>İşlem</th><th className="!text-right">Tutar</th><th>Açıklama</th></tr>
              </thead>
              <tbody>
                {ledger.map((item) => (
                  <tr key={item.id}>
                    <td className="whitespace-nowrap">{new Date(item.createdAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="font-semibold text-slate-900">{item.customer?.fullName || "Silinmiş müşteri"}</td>
                    <td>{item.type === "DEBIT" ? "Borç eklendi" : "Tahsilat alındı"}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{Number(item.amount).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</td>
                    <td>{item.description || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: Edit Credit Limit */}
      {isLimitModalOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
            <div>
              <h3 className="text-xl font-bold text-slate-900">Veresiye limiti</h3>
              <p className="text-sm text-slate-600 mt-1">{selectedCustomer.fullName} en fazla bu kadar borçlanabilir.</p>
            </div>

            <form onSubmit={handleUpdateLimit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">Limit (TL)</label>
                <input
                  type="number"
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent tabular-nums"
                  placeholder="örn. 5000"
                  value={newLimitValue}
                  onChange={(e) => setNewLimitValue(e.target.value)}
                  min="0"
                  step="0.01"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLimitModalOpen(false)}
                  className="plain-btn"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add Cari Entry */}
      {isEntryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900">{entryType === "DEBIT" ? "Borç ekle" : "Tahsilat al"}</h3>
              <p className="mt-1 text-sm text-slate-600">{entryType === "DEBIT" ? "Tutar müşterinin borcuna eklenir." : "Tutar müşterinin borcundan düşer."}</p>
            </div>

            <form onSubmit={handleAddEntry} className="space-y-4">
              <label className="form-label">
                Müşteri
                <select className="field" value={entryCustomerId} onChange={(e) => setEntryCustomerId(e.target.value)} required>
                  <option value="">Müşteri seçin</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.fullName} ({c.phone})</option>
                  ))}
                </select>
              </label>
              <label className="form-label">
                Tutar (TL)
                <input type="number" className="field" value={entryAmount} onChange={(e) => setEntryAmount(e.target.value)} min="0.01" step="0.01" required />
              </label>
              <label className="form-label">
                {entryType === "CREDIT" ? "Paranın girdiği hesap" : "Elden ya da bankadan para verdiyseniz hesabı"}
                <select className="field" value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)}>
                  <option value="">{entryType === "CREDIT" ? "Hesaba işleme" : "Para çıkışı yok"}</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({Number(b.balance).toLocaleString("tr-TR")} TL)</option>
                  ))}
                </select>
              </label>
              <label className="form-label">
                Açıklama
                <textarea className="field h-20 resize-none" value={entryDesc} onChange={(e) => setEntryDesc(e.target.value)} />
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEntryModalOpen(false)}
                  className="plain-btn"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Add Customer */}
      {isAddCustomerModalOpen && (
        <CustomerQuickAddModal
          onClose={() => setIsAddCustomerModalOpen(false)}
          onCreated={() => {
            setIsAddCustomerModalOpen(false);
            fetchData();
          }}
        />
      )}
    </section>
  );
}


