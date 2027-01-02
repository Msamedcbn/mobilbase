"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm-modal";
import { useShopSession } from "@/components/shop/access";
import { isManager } from "@/lib/shop-nav";

type Branch = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
};

type AppUser = {
  id: string;
  branchId: string | null;
};

type Product = {
  id: string;
  name: string;
  barcode: string;
  category: string | null;
  stock: number;
  salePrice?: string | number;
  branchStocks?: Array<{
    id: string;
    branchId: string;
    stock: number;
    price?: string | number | null;
    branch: Branch | null;
  }>;
};

export default function BranchesPage() {
  const canManage = isManager(useShopSession().user?.role ?? "");
  const { confirm, confirmDialog } = useConfirm();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Branch form state
  const [showAddModal, setShowAddModal] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  // Stock transfer form state
  const [selectedProductId, setSelectedProductId] = useState("");
  const [sourceBranchId, setSourceBranchId] = useState("");
  const [targetBranchId, setTargetBranchId] = useState("");
  const [transferQty, setTransferQty] = useState(1);
  const [editingPriceBranchId, setEditingPriceBranchId] = useState<string | null>(null);
  const [priceInputValue, setPriceInputValue] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);

  // Added States for branch performance & history
  const [performance, setPerformance] = useState<any[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [transferHistory, setTransferHistory] = useState<any[]>([]);
  const [perfFrom, setPerfFrom] = useState("");
  const [perfTo, setPerfTo] = useState("");
  const [showPerfRangeForm, setShowPerfRangeForm] = useState(false);

  // Personnel roster — kept read-only here just for branch card staff counts;
  // full personnel management now lives on its own /personel-yonetimi page.
  const [users, setUsers] = useState<AppUser[]>([]);

  // Active UI tab state
  const [activeTab, setActiveTab] = useState<"branches" | "transfers">("branches");

  async function loadData() {
    setLoading(true);
    try {
      const [bRes, pRes, uRes] = await Promise.all([
        fetch("/api/branches"),
        fetch("/api/products"),
        fetch("/api/admin/users").catch(() => null),
      ]);
      const bJson = await bRes.json();
      const pJson = await pRes.json();
      setBranches(Array.isArray(bJson) ? bJson : ((bJson as any).data || []));
      setProducts(Array.isArray(pJson) ? pJson : ((pJson as any).data || []));

      if (uRes && uRes.ok) {
        const uJson = await uRes.json();
        setUsers(Array.isArray(uJson) ? uJson : ((uJson as any).data || []));
      }
    } catch {
      toast.error("Şube ve ürün verileri yüklenemedi");
    } finally {
      setLoading(false);
    }
  }

  async function loadPerformanceAndHistory(from?: string, to?: string) {
    try {
      const perfParams = new URLSearchParams();
      if (from) perfParams.set("from", from);
      if (to) perfParams.set("to", to);
      const perfUrl = `/api/branches/performance${perfParams.toString() ? `?${perfParams.toString()}` : ""}`;
      const [perfRes, histRes] = await Promise.all([
        fetch(perfUrl),
        fetch("/api/products/transfer/history")
      ]);
      const perfJson = await perfRes.json();
      const histJson = await histRes.json();

      if (perfJson && perfJson.performance) {
        setPerformance(perfJson.performance);
        setTotalRevenue(perfJson.totalRevenue || 0);
      } else if (perfJson && perfJson.data) {
        setPerformance(perfJson.data.performance || []);
        setTotalRevenue(perfJson.data.totalRevenue || 0);
      }

      if (Array.isArray(histJson)) {
        setTransferHistory(histJson);
      } else if (histJson && histJson.data) {
        setTransferHistory(histJson.data || []);
      }
    } catch {
      // Fail silently
    }
  }

  useEffect(() => {
    loadData();
    loadPerformanceAndHistory();
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  async function saveBranchPrice(branchId: string) {
    if (!selectedProductId) return;
    const trimmed = priceInputValue.trim();
    const price = trimmed === "" ? null : Number(trimmed);
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      toast.warning("Geçerli bir fiyat girin");
      return;
    }
    setSavingPrice(true);
    try {
      const res = await fetch("/api/products/branch-price", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProductId, branchId, price }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Fiyat kaydedilemedi");
      toast.success(price === null ? "Şube fiyatı kaldırıldı, genel fiyata dönüldü." : "Şube fiyatı kaydedildi.");
      setEditingPriceBranchId(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Fiyat kaydedilemedi");
    } finally {
      setSavingPrice(false);
    }
  }

  async function handleAddOrEditBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!branchName.trim()) {
      toast.warning("Şube adı gereklidir");
      return;
    }

    const payload = {
      name: branchName,
      address: branchAddress || null,
      phone: branchPhone || null,
    };

    try {
      const url = editingBranch ? `/api/branches/${editingBranch.id}` : "/api/branches";
      const method = editingBranch ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Şube kaydedilemedi");

      toast.success(data.message || "Şube kaydedildi");
      setBranchName("");
      setBranchAddress("");
      setBranchPhone("");
      setEditingBranch(null);
      setShowAddModal(false);
      loadData();
      loadPerformanceAndHistory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    }
  }

  async function handleDeleteBranch(id: string) {
    if (!(await confirm("Bu şubeyi silmek istediğinizden emin misiniz?", { danger: true, confirmLabel: "Sil" }))) return;
    try {
      const res = await fetch(`/api/branches/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Şube silinemedi");

      toast.success("Şube silindi");
      loadData();
      loadPerformanceAndHistory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProductId || !sourceBranchId || !targetBranchId || transferQty <= 0) {
      toast.warning("Lütfen tüm alanları doldurun ve transfer adedini girin");
      return;
    }

    try {
      const res = await fetch("/api/products/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProductId,
          sourceBranchId,
          targetBranchId,
          quantity: transferQty
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transfer başarısız");

      toast.success(data.message || "Stok transferi gerçekleştirildi");
      setTransferQty(1);
      loadData();
      loadPerformanceAndHistory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    }
  }

  return (
    <section className="space-y-5">
      <div className="page-head">
        <div>
          <h1>Şubeler</h1>
          <p>Şubelerin cirosu ve aralarındaki stok transferleri.</p>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab("branches")}
          className={`flex items-center gap-2 py-3 px-4 text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "branches"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-600 hover:text-slate-800"
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          Şubeler ve Performans
        </button>

        <button
          onClick={() => setActiveTab("transfers")}
          className={`flex items-center gap-2 py-3 px-4 text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "transfers"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-600 hover:text-slate-800"
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
          Stok Transferi
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === "branches" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Branches list */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="panel-title">Şubeler</h2>
              {canManage && (
              <button 
                onClick={() => {
                  setEditingBranch(null);
                  setBranchName("");
                  setBranchAddress("");
                  setBranchPhone("");
                  setShowAddModal(true);
                }} 
                className="primary-btn"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Yeni Şube Ekle
              </button>
              )}
            </div>

            {branches.length === 0 ? (
              <div className="panel"><div className="empty-box">{loading ? "Şubeler yükleniyor…" : "Henüz şube yok. Yeni Şube Ekle düğmesiyle ilk şubeyi açın."}</div></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {branches.map((b) => {
                  const branchUsers = users.filter((u) => u.branchId === b.id);
                  const staffCount = branchUsers.length;
                  
                  return (
                    <div key={b.id} className="panel group relative overflow-hidden flex flex-col justify-between p-5 transition-all duration-300">
                      
                      <div className="space-y-3">
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold text-base shadow-inner shrink-0">
                              {b.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <h4 className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors duration-200">{b.name}</h4>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md mt-1 select-none">
                                <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                </svg>
                                <span className="tabular-nums">{staffCount}</span> Personel
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5 text-sm text-slate-600">
                          <p className="flex items-center">
                            <svg className="w-4 h-4 text-slate-500 mr-2 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 00.096.807L7 9.773V13a9 9 0 009 9h3.227l1.043-1.043a1 1 0 00.096-.807l-.548-2.2a1 1 0 01.725-.94H21a2 2 0 012 2v3a2 2 0 01-2 2h-3.09a4.5 4.5 0 01-2.94-1.11L3.3 5.3a4.5 4.5 0 01-1.11-2.94V5z" />
                            </svg>
                            {b.phone || "Telefon belirtilmemiş"}
                          </p>
                          <p className="flex items-start">
                            <svg className="w-4 h-4 text-slate-500 mr-2 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <span className="line-clamp-2">{b.address || "Adres bilgisi eklenmemiş"}</span>
                          </p>
                        </div>
                      </div>

                      {canManage && (
                      <div className="flex gap-2 mt-4 pt-4 border-t border-slate-100">
                        <button 
                          onClick={() => {
                            setEditingBranch(b);
                            setBranchName(b.name);
                            setBranchAddress(b.address || "");
                            setBranchPhone(b.phone || "");
                            setShowAddModal(true);
                          }}
                          className="flex-1 field py-2 text-xs font-semibold hover:border-blue-500 hover:text-blue-600 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                          Düzenle
                        </button>
                        <button 
                          onClick={() => handleDeleteBranch(b.id)}
                          className="field py-2 text-xs font-semibold border-rose-100 text-rose-700 bg-rose-50/20 hover:bg-rose-50 hover:border-rose-300 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          style={{ width: "fit-content", paddingLeft: 12, paddingRight: 12 }}
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          Sil
                        </button>
                      </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Performance and stats */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900">Şubelerin satışı</h3>
              <button
                type="button"
                onClick={() => setShowPerfRangeForm((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                  showPerfRangeForm ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Tarih
              </button>
            </div>
            {showPerfRangeForm && (
              <form
                onSubmit={(e) => { e.preventDefault(); void loadPerformanceAndHistory(perfFrom, perfTo); }}
                className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
              >
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-slate-500">Başlangıç</label>
                  <input type="date" value={perfFrom} onChange={(e) => setPerfFrom(e.target.value)} required className="field text-xs py-1.5 px-2" style={{ width: "8.5rem" }} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-slate-500">Bitiş</label>
                  <input type="date" value={perfTo} onChange={(e) => setPerfTo(e.target.value)} className="field text-xs py-1.5 px-2" style={{ width: "8.5rem" }} />
                </div>
                <button type="submit" className="primary-btn text-xs py-1.5 px-3">Uygula</button>
                {perfFrom && (
                  <button
                    type="button"
                    onClick={() => { setPerfFrom(""); setPerfTo(""); void loadPerformanceAndHistory(); }}
                    className="field text-xs py-1.5 px-3 cursor-pointer"
                  >
                    Temizle
                  </button>
                )}
              </form>
            )}
            <div className="panel p-5">
              <dl className="figure"><dt>Toplam satış</dt><dd>{Number(totalRevenue).toLocaleString("tr-TR")} TL</dd></dl>
              {performance.length === 0 ? (
                <p className="muted mt-3">Bu dönemde satış yok.</p>
              ) : (
                <ul className="share-list">
                  {performance.map((p) => (
                    <li key={p.id}>
                      <span>{p.name}</span>
                      <span><b className="font-semibold text-slate-900">{Number(p.revenue).toLocaleString("tr-TR")} TL</b> <span className="text-slate-600">(%{p.percentage})</span></span>
                      <i style={{ width: `${p.revenue > 0 ? Math.max(1, p.percentage) : 0}%` }} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "transfers" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column 1: Transfer Form */}
            <div className="panel p-5 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Şubeler Arası Stok Transferi</h3>
                <p className="text-xs text-slate-600">Ürünü bir şubeden diğerine aktarın.</p>
              </div>

              <form onSubmit={handleTransfer} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 block">Ürün Seçin</label>
                  <select 
                    className="field font-medium cursor-pointer" 
                    value={selectedProductId} 
                    onChange={(e) => {
                      setSelectedProductId(e.target.value);
                      setSourceBranchId("");
                      setTargetBranchId("");
                    }}
                  >
                    <option value="">Ürün arayın veya seçin...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.barcode})</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 block">Kaynak Şube</label>
                    <select 
                      className="field font-medium cursor-pointer" 
                      value={sourceBranchId} 
                      onChange={(e) => setSourceBranchId(e.target.value)}
                      disabled={!selectedProductId}
                    >
                      <option value="">Şube seçin...</option>
                      {selectedProduct?.branchStocks?.map((s) => (
                        <option key={s.branchId} value={s.branchId}>
                          {s.branch?.name || `Şube: ${s.branchId}`} (Mevcut Stok: {s.stock})
                        </option>
                      )) || branches.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 block">Hedef Şube</label>
                    <select 
                      className="field font-medium cursor-pointer" 
                      value={targetBranchId} 
                      onChange={(e) => setTargetBranchId(e.target.value)}
                      disabled={!selectedProductId}
                    >
                      <option value="">Şube seçin...</option>
                      {branches
                        .filter((b) => b.id !== sourceBranchId)
                        .map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 block">Transfer Miktarı (Adet)</label>
                  <input 
                    type="number" 
                    min={1} 
                    className="field font-semibold" 
                    value={transferQty} 
                    onChange={(e) => setTransferQty(Math.max(1, parseInt(e.target.value, 10)))}
                    disabled={!selectedProductId}
                  />
                </div>

                <button 
                  type="submit" 
                  className="primary-btn w-full py-3" 
                  disabled={loading || !selectedProductId}
                >
                  <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                  </svg>
                  Transferi Gerçekleştir
                </button>
              </form>
            </div>

            {/* Column 2: Selected Product stock breakdown */}
            <div className="panel p-5 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Şube Stok Durumu</h3>
                <p className="text-xs text-slate-600">Seçili ürünün şubeler arasındaki envanter dağılımı</p>
              </div>

              {!selectedProduct ? (
                <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-8 text-center min-h-[250px]">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <h4 className="font-bold text-slate-700">Ürün Seçilmedi</h4>
                  <p className="text-xs text-slate-600 max-w-xs mt-1 leading-relaxed">
                    Şube dağılımını görmek ve transfer işlemini başlatmak için lütfen formdan bir ürün seçin
                  </p>
                </div>
              ) : (
                <div className="space-y-4 animate-fade-in">
                  <div className="bg-slate-50 p-4 border border-slate-100 rounded-xl space-y-2 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-slate-500/5 rounded-bl-full flex items-center justify-center pointer-events-none">
                      <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs text-blue-600 font-bold ">{selectedProduct.category || "Genel"}</span>
                      <h4 className="font-bold text-slate-800 text-base">{selectedProduct.name}</h4>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 font-medium">
                      <span>Barkod: <strong className="text-slate-600 tabular-nums">{selectedProduct.barcode}</strong></span>
                      <span>Toplam Stok: <strong className="text-slate-600 tabular-nums">{selectedProduct.stock}</strong> adet</span>
                      {selectedProduct.salePrice !== undefined && (
                        <span>Genel Fiyat: <strong className="text-slate-600 tabular-nums">{Number(selectedProduct.salePrice).toLocaleString("tr-TR")} TL</strong></span>
                      )}
                    </div>
                  </div>

                  <div className="border border-slate-100 rounded-xl overflow-hidden">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Şube</th>
                          <th style={{ textAlign: "right" }}>Mevcut Stok</th>
                          <th style={{ textAlign: "right" }}>Şube Fiyatı</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedProduct.branchStocks && selectedProduct.branchStocks.length > 0 ? (
                          selectedProduct.branchStocks.map((s) => (
                            <tr key={s.id} className="hover:bg-slate-50/50">
                              <td className="font-bold text-slate-700">
                                {s.branch?.name || `Şube: ${s.branchId}`}
                              </td>
                              <td style={{ textAlign: "right" }} className="font-bold text-slate-900">
                                <span className="tabular-nums">{s.stock}</span> adet
                              </td>
                              <td style={{ textAlign: "right" }}>
                                {editingPriceBranchId === s.branchId ? (
                                  <div className="flex items-center justify-end gap-1.5">
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      autoFocus
                                      className="field w-24 text-right text-xs py-1 px-2"
                                      placeholder="Genel fiyat"
                                      value={priceInputValue}
                                      onChange={(e) => setPriceInputValue(e.target.value)}
                                    />
                                    <button
                                      type="button"
                                      disabled={savingPrice}
                                      onClick={() => saveBranchPrice(s.branchId)}
                                      className="w-6 h-6 rounded-md flex items-center justify-center text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                                      title="Kaydet"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                      </svg>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingPriceBranchId(null)}
                                      className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                                      title="Vazgeç"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPriceBranchId(s.branchId);
                                      setPriceInputValue(s.price !== null && s.price !== undefined ? String(s.price) : "");
                                    }}
                                    className="font-semibold text-blue-700 hover:underline text-xs"
                                  >
                                    {s.price !== null && s.price !== undefined
                                      ? <span className="tabular-nums">{Number(s.price).toLocaleString("tr-TR")} TL</span>
                                      : "Genel fiyat"}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={3} className="text-center text-slate-500 text-xs py-8">
                              Bu ürün için henüz şube bazlı stok bilgisi girilmemiştir.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Panel: Transfer History */}
          <div className="panel p-5 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Transfer Geçmişi</h3>
              <p className="text-xs text-slate-600">Şubeler arasında yapılmış geçmiş stok transferi kayıtları</p>
            </div>

            <div className="panel-scroll max-h-[300px] overflow-y-auto">
              {transferHistory.length === 0 ? (
                <div className="empty-box">Kayıtlı transfer geçmişi bulunmuyor.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Tarih / Saat</th>
                      <th>Ürün Bilgisi</th>
                      <th>Kaynak Şube</th>
                      <th>Hedef Şube</th>
                      <th style={{ textAlign: "right" }}>Miktar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transferHistory.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/50">
                        <td className="text-xs text-slate-600 font-medium tabular-nums">
                          {new Date(h.createdAt).toLocaleString("tr-TR")}
                        </td>
                        <td className="font-bold text-slate-800">
                          {h.productName || "Bilinmeyen Ürün"}
                        </td>
                        <td>
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 border border-rose-500/15 select-none">
                            {h.sourceBranchName || "Bilinmeyen Şube"}
                          </span>
                        </td>
                        <td>
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/15 select-none">
                            {h.targetBranchName || "Bilinmeyen Şube"}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }} className="font-bold text-blue-600 text-sm">
                          <span className="tabular-nums">{h.quantity}</span> adet
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Branch Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 z-[150] flex items-center justify-center p-4">
          <div className="panel w-full max-w-[460px] p-6 space-y-4 animate-scale-in">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingBranch ? "Şubeyi Düzenle" : "Yeni Şube Ekle"}
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <form onSubmit={handleAddOrEditBranch} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 block">Şube Adı *</label>
                <input 
                  type="text" 
                  className="field" 
                  value={branchName} 
                  onChange={(e) => setBranchName(e.target.value)} 
                  placeholder="Örn: Kadıköy Şubesi"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 block">Telefon Numarası</label>
                <input 
                  type="text" 
                  className="field" 
                  value={branchPhone} 
                  onChange={(e) => setBranchPhone(e.target.value)} 
                  placeholder="Örn: 0216 123 45 67"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 block">Adres</label>
                <textarea 
                  className="field" 
                  rows={3} 
                  value={branchAddress} 
                  onChange={(e) => setBranchAddress(e.target.value)} 
                  placeholder="Şubenin tam adresi..."
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  type="button" 
                  className="flex-1 field py-2.5 font-bold bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                  onClick={() => setShowAddModal(false)}
                >
                  İptal
                </button>
                <button type="submit" className="flex-1 primary-btn py-2.5">Kaydet</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDialog}
    </section>
  );
}
