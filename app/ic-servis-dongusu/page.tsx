"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type StockItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand?: string | null;
  model?: string | null;
  variantColor?: string | null;
  variantStorage?: string | null;
  serialNumber?: string | null;
  imei?: string | null;
  quantity: number;
  purchasePrice: number | string;
  salePrice: number | string;
  purchaseDocType?: string | null;
  purchaseDocNo?: string | null;
  minThreshold: number;
  updatedAt?: string;
};

type StockCostEvent = {
  id: string;
  type: string;
  amount: number;
  costDelta: number;
  unitCostAfter: number;
  note?: string | null;
  referenceNo?: string | null;
  createdAt: string;
};

export default function InternalServiceFlowPage() {
  const serviceOperationOptions = [
    "Ekran değişti",
    "Kasa değişti",
    "Pil değişti",
    "Anakart değişti",
    "Arka kapak değişti",
    "Kamera değişti",
    "Şarj soketi değişti",
  ] as const;

  const [items, setItems] = useState<StockItem[]>([]);
  const [inServiceItems, setInServiceItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedItemId, setSelectedItemId] = useState<string>("");
  const [costEvents, setCostEvents] = useState<StockCostEvent[]>([]);
  const [flowBuybackPrice, setFlowBuybackPrice] = useState("");
  const [flowServiceOperations, setFlowServiceOperations] = useState<string[]>([]);
  const [flowServiceNote, setFlowServiceNote] = useState("");
  const [flowSalePrice, setFlowSalePrice] = useState("");
  const [flowStatusLoading, setFlowStatusLoading] = useState(false);

  // Stats tab / filter
  const [statusFilter, setStatusFilter] = useState<"ALL" | "IN_SERVICE" | "COMPLETED" | "READY">("ALL");

  async function fetchItems() {
    setLoading(true);
    try {
      const res = await fetch("/api/stock-items");
      const json = await res.json();
      setItems(Array.isArray(json) ? json : []);
    } catch {
      toast.error("Stok verileri yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function fetchInServiceItems() {
    try {
      const res = await fetch("/api/stock-items/in-service");
      const json = await res.json();
      setInServiceItems(Array.isArray(json) ? json : []);
    } catch {
      setInServiceItems([]);
    }
  }

  async function fetchCostEvents(itemId: string) {
    try {
      const res = await fetch(`/api/stock-items/${itemId}/cost-events`);
      const json = await res.json();
      setCostEvents(Array.isArray(json.events) ? json.events : []);
    } catch {
      setCostEvents([]);
    }
  }

  useEffect(() => {
    void fetchItems();
    void fetchInServiceItems();
  }, []);

  useEffect(() => {
    if (selectedItemId) {
      void fetchCostEvents(selectedItemId);
      const item = items.find((x) => x.id === selectedItemId);
      if (item) {
        setFlowSalePrice(String(Number(item.salePrice || 0)));
      }
      setFlowServiceOperations([]);
      setFlowServiceNote("");
    } else {
      setCostEvents([]);
      setFlowServiceOperations([]);
      setFlowServiceNote("");
    }
  }, [selectedItemId, items]);

  const selectedItem = useMemo(() => {
    return items.find((x) => x.id === selectedItemId) || null;
  }, [items, selectedItemId]);

  // Stepper calculations
  const flowStepsStatus = useMemo(() => {
    if (!selectedItem) return { step1: "pending", step2: "pending", step3: "pending" };
    
    const hasSentToService = costEvents.some(ev => ev.type === "INTERNAL_SELL_TO_SERVICE");
    const hasBuyback = costEvents.some(ev => ev.type === "INTERNAL_BUYBACK_FROM_SERVICE");
    
    return {
      step1: hasSentToService ? "completed" : "active",
      step2: hasBuyback ? "completed" : (hasSentToService ? "active" : "pending"),
      step3: hasBuyback ? "active" : "pending",
    };
  }, [selectedItem, costEvents]);

  const flowTotals = useMemo(() => {
    if (!selectedItem) return { initial: 0, addedCost: 0, total: 0, sale: 0, profit: 0, margin: 0 };
    
    const buybackEvent = costEvents.find((e) => e.type === "INTERNAL_BUYBACK_FROM_SERVICE");
    const total = Number(selectedItem.purchasePrice);
    
    const addedCost = buybackEvent ? Number(buybackEvent.amount) : costEvents
      .filter((e) => e.type === "SERVICE_COST_PART" || e.type === "SERVICE_COST_LABOR")
      .reduce((sum, e) => sum + Number(e.amount), 0);

    const initial = Math.max(0, total - addedCost);
    const sale = Number(selectedItem.salePrice);
    const profit = sale - total;
    const margin = total > 0 ? (profit / total) * 100 : 0;
    
    return {
      initial,
      addedCost,
      total,
      sale,
      profit,
      margin,
    };
  }, [selectedItem, costEvents]);

  // Actions
  async function handleSendToService() {
    if (!selectedItemId) return;

    setFlowStatusLoading(true);
    try {
      const res = await fetch(`/api/stock-items/${selectedItemId}/cost-events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "INTERNAL_SELL_TO_SERVICE",
          amount: 0,
          note: "Cihaz onarım ve parça yenileme için teknik servise sevk edildi. (İç Satış)",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "İşlem başarısız");
      toast.success("Cihaz başarıyla teknik servise sevk edildi.");
      await fetchItems();
      await fetchInServiceItems();
      await fetchCostEvents(selectedItemId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    } finally {
      setFlowStatusLoading(false);
    }
  }

  async function handleBuybackFromService(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItemId) return;
    const targetPrice = Number(flowBuybackPrice || 0);
    if (!targetPrice || targetPrice <= 0) return toast.error("Geçerli bir geri alım fiyatı girin.");

    const selectedItem = items.find((x) => x.id === selectedItemId);
    if (!selectedItem) return;

    const currentCost = Number(selectedItem.purchasePrice);
    let amount = 0;
    let note = "Cihaz onarımı tamamlanarak vitrin/mağaza stoğuna geri alındı.";

    if (targetPrice > currentCost) {
      amount = targetPrice - currentCost;
      note = `Teknik servisten geri satın alındı. Servis onarım bedeli maliyete yansıtıldı. (Geri Alım: ${targetPrice.toLocaleString("tr-TR")} TL)`;
    } else {
      toast.error(`Geri alım fiyatı, mevcut maliyetten (${currentCost.toLocaleString("tr-TR")} TL) düşük olamaz.`);
      return;
    }

    const detailLines: string[] = [];
    if (flowServiceOperations.length > 0) {
      detailLines.push(`Yapılan İşlemler: ${flowServiceOperations.join(", ")}`);
    }
    if (flowServiceNote.trim()) {
      detailLines.push(`Servis Notu: ${flowServiceNote.trim()}`);
    }
    if (detailLines.length > 0) {
      note = `${note}\n${detailLines.join("\n")}`;
    }

    setFlowStatusLoading(true);
    try {
      const res = await fetch(`/api/stock-items/${selectedItemId}/cost-events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "INTERNAL_BUYBACK_FROM_SERVICE",
          amount,
          note,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "İşlem başarısız");
      toast.success("Cihaz başarıyla mağaza satış stoğuna geri alındı.");
      setFlowBuybackPrice("");
      setFlowServiceOperations([]);
      setFlowServiceNote("");
      await fetchItems();
      await fetchInServiceItems();
      await fetchCostEvents(selectedItemId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    } finally {
      setFlowStatusLoading(false);
    }
  }

  function handleToggleServiceOperation(operation: string) {
    setFlowServiceOperations((prev) =>
      prev.includes(operation) ? prev.filter((item) => item !== operation) : [...prev, operation],
    );
  }

  async function handleUpdateSalePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItemId) return;
    const salePrice = Number(flowSalePrice || 0);
    if (!salePrice || salePrice <= 0) return toast.error("Geçerli bir satış fiyatı girin.");
    const selectedItem = items.find((i) => i.id === selectedItemId);
    if (!selectedItem) return;

    setFlowStatusLoading(true);
    try {
      const res = await fetch(`/api/stock-items/${selectedItemId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: selectedItem.sku,
          name: selectedItem.name,
          category: selectedItem.category,
          brand: selectedItem.brand,
          model: selectedItem.model,
          variantColor: selectedItem.variantColor,
          variantStorage: selectedItem.variantStorage,
          serialNumber: selectedItem.serialNumber,
          imei: selectedItem.imei,
          quantity: selectedItem.quantity,
          purchasePrice: selectedItem.purchasePrice,
          salePrice,
          minThreshold: selectedItem.minThreshold,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "İşlem başarısız");

      await fetch(`/api/stock-items/${selectedItemId}/cost-events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "MANUAL_ADJUSTMENT",
          amount: 0,
          note: "__INTERNAL_SERVICE_STEP3_COMPLETED__ Vitrin listeleme tamamlandı.",
        }),
      });

      toast.success("Cihaz satış fiyatı başarıyla güncellendi.");
      await fetchItems();
      await fetchInServiceItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    } finally {
      setFlowStatusLoading(false);
    }
  }

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      // Filter by search query
      const matchesSearch = !query || `${item.sku} ${item.name} ${item.brand || ""} ${item.model || ""} ${item.imei || ""} ${item.serialNumber || ""}`
        .toLowerCase()
        .includes(query);

      return matchesSearch;
    });
  }, [items, searchQuery]);

  const getEventTypeName = (type: string) => {
    switch (type) {
      case "PURCHASE_EXTERNAL": return "Dış Satın Alım";
      case "INTERNAL_SELL_TO_SERVICE": return "İç Servise Sevk (Satış)";
      case "SERVICE_COST_LABOR": return "İşçilik Maliyeti";
      case "SERVICE_COST_PART": return "Parça Maliyeti";
      case "INTERNAL_BUYBACK_FROM_SERVICE": return "Servisten Geri Satın Alım";
      case "MANUAL_ADJUSTMENT": return "Manuel Maliyet Düzeltmesi";
      default: return type;
    }
  };

  const getEventTypeColor = (type: string) => {
    switch (type) {
      case "PURCHASE_EXTERNAL": return "bg-emerald-50 border border-emerald-100 text-emerald-700";
      case "INTERNAL_SELL_TO_SERVICE": return "bg-blue-50 border border-blue-100 text-blue-600";
      case "SERVICE_COST_LABOR": return "bg-amber-50 border border-amber-100 text-amber-700";
      case "SERVICE_COST_PART": return "bg-amber-50 border border-amber-100 text-amber-700";
      case "INTERNAL_BUYBACK_FROM_SERVICE": return "bg-blue-50 border border-blue-100 text-blue-600 font-bold";
      case "MANUAL_ADJUSTMENT": return "bg-slate-50 border border-slate-100 text-slate-700";
      default: return "bg-slate-50 border border-slate-100 text-slate-700";
    }
  };

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="page-head">
        <div>
          <h1>İç Servis</h1>
          <p>Satın alıp kendi servisinizde onardığınız cihazların maliyeti.</p>
        </div>
      </div>

      {/* Grid Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Device Selection and List */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="panel p-4 bg-amber-50/50 border border-amber-200/70 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-xs font-bold text-amber-900">Teknik Servisteki Cihazlar</h3>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                {inServiceItems.length} Adet
              </span>
            </div>
            {inServiceItems.length === 0 ? (
              <p className="m-0 text-xs text-amber-700/80">Şu an serviste bekleyen cihaz yok.</p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                {inServiceItems.slice(0, 8).map((item) => (
                  <button
                    key={`service-${item.id}`}
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className={`text-left rounded-lg border px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                      selectedItemId === item.id
                        ? "bg-white border-amber-400"
                        : "bg-white border-amber-200 hover:bg-white"
                    }`}
                  >
                    <div className="font-semibold text-slate-800 line-clamp-1">{item.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums line-clamp-1">{item.sku}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="panel p-5 bg-white flex flex-col gap-3">
            <h3 className="m-0 text-sm font-bold text-slate-800 flex items-center gap-2">
              <svg className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              Cihaz seç
            </h3>
            
            <input
              type="text"
              className="field w-full text-xs"
              placeholder="Cihaz adı ya da IMEI"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

            <div className="flex flex-col gap-2 overflow-y-auto max-h-[500px] border border-slate-100 rounded-xl p-1.5 bg-slate-50/30">
              {loading ? (
                <div className="p-4 text-center text-xs text-slate-500">Yükleniyor...</div>
              ) : filteredItems.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">Cihaz bulunamadı.</div>
              ) : (
                filteredItems.map((item) => {
                  const isSelected = item.id === selectedItemId;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSelectedItemId(item.id)}
                      className={`flex flex-col gap-1.5 p-3 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? "bg-blue-50/50 border-blue-500 shadow-sm"
                          : "bg-white border-slate-200/60 hover:bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <span className="text-sm font-semibold text-slate-900">{item.name}</span>
                      
                      {item.imei && (
                        <div className="text-xs text-slate-500 tabular-nums">
                          IMEI: {item.imei}
                        </div>
                      )}
                      {!item.imei && <div className="text-xs text-slate-600">{item.sku}</div>}

                      <div className="flex justify-between items-center text-xs pt-1.5 border-t border-slate-100/60 w-full mt-0.5">
                        <span className="text-slate-500">Maliyet: <strong className="text-slate-700">{Number(item.purchasePrice).toLocaleString("tr-TR")} TL</strong></span>
                        <span className="text-blue-600 font-semibold">Satış: {Number(item.salePrice).toLocaleString("tr-TR")} TL</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Columns: Main Flow Stepper & Financials */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {selectedItem ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Stepper Card */}
              <div className="md:col-span-7 flex flex-col gap-6">
                {/* Product Detail Card */}
                <div className="panel p-5 bg-white border border-slate-200">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="m-0 text-sm font-bold text-slate-800">{selectedItem.name}</h3>
                      <p className="m-0 text-xs text-slate-500 mt-1 tabular-nums">SKU: {selectedItem.sku} {selectedItem.imei ? `| IMEI: ${selectedItem.imei}` : ""}</p>
                    </div>
                    <button
                      onClick={() => setSelectedItemId("")}
                      title="Kapat"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-500">
                    <div>Kategori: <strong className="text-slate-700">{selectedItem.category}</strong></div>
                    {selectedItem.brand && <div>Marka: <strong className="text-slate-700">{selectedItem.brand}</strong></div>}
                    {selectedItem.model && <div>Model: <strong className="text-slate-700">{selectedItem.model}</strong></div>}
                  </div>
                </div>

                {/* Visual Flowchart Stepper */}
                <div className="panel p-6 bg-slate-50/50 border-slate-200/50 rounded-xl flex justify-between items-center gap-4 relative overflow-hidden">
                                    
                  {[
                    { label: "İç Servise Sevk", desc: "Servise Gönderme/Satış", status: flowStepsStatus.step1 },
                    { label: "Servisten Geri Al", desc: "Maliyet Güncelleme", status: flowStepsStatus.step2 },
                    { label: "Vitrin Listeleme", desc: "Satış Fiyatı Belirle", status: flowStepsStatus.step3 }
                  ].map((step, idx) => {
                    const isCompleted = step.status === "completed";
                    const isActive = step.status === "active";
                    return (
                      <div key={idx} className="flex-1 flex flex-col items-center text-center relative z-10 w-full">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-300 border ${
                          isCompleted
                            ? "bg-blue-50 border-blue-500 text-blue-600 shadow-md"
                            : isActive
                            ? "bg-blue-600 border-blue-600 text-white shadow-lg font-bold"
                            : "bg-slate-100 border-slate-200 text-slate-500"
                        }`}>
                          {isCompleted ? (
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            idx + 1
                          )}
                        </div>
                        <div className="mt-2.5">
                          <p className={`m-0 text-xs font-bold ${isActive ? "text-blue-600" : isCompleted ? "text-slate-800" : "text-slate-500"}`}>{step.label}</p>
                          <p className="m-0 text-xs text-slate-500 mt-0.5">{step.desc}</p>
                        </div>
                        {idx < 2 && (
                          <div className="hidden md:block absolute top-[18px] left-[calc(50%+18px)] right-[calc(-50%+18px)] h-[1.5px] bg-slate-200 -z-10">
                            <div className={`h-full transition-all duration-500 ${
                              isCompleted ? "bg-blue-500 w-full" : "bg-transparent w-0"
                            }`} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Step Actions Panel */}
                <div className="flex flex-col gap-4">
                  {/* Step 1: İç Servise Sevk */}
                  <div className={`panel p-5 bg-white border transition-all duration-300 relative ${
                    flowStepsStatus.step1 === "completed"
                      ? "border-slate-200 bg-slate-50/20"
                      : "border-blue-600/40 shadow-sm bg-white"
                  }`}>
                    <div className="flex gap-3 items-start">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        flowStepsStatus.step1 === "completed"
                          ? "bg-blue-50 text-blue-600 border border-blue-100"
                          : "bg-blue-600 text-white"
                      }`}>1</div>

                      <div className="flex-1">
                        <div className="flex justify-between items-start flex-wrap gap-2">
                          <h4 className="m-0 text-xs font-bold text-slate-800">
                            Servise gönder
                          </h4>
                          {flowStepsStatus.step1 === "completed" ? (
                            <span className="text-blue-600 bg-blue-50 border border-blue-200 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              Sevk Edildi
                            </span>
                          ) : (
                            <span className="text-blue-600 bg-blue-50 border border-blue-200 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                              Gönderim Bekliyor
                            </span>
                          )}
                        </div>
                        <p className="m-0 text-slate-500 text-xs mt-0.5">Cihazın onarım için kendi teknik servisinize çıkış işlemini onaylayın.</p>
                        
                        <div className="flex gap-4 mt-3 text-xs">
                          <div>
                            <span className="text-slate-500">Başlangıç Maliyeti:</span> <strong className="text-slate-700">{flowTotals.initial.toLocaleString("tr-TR")} TL</strong>
                          </div>
                        </div>

                        {flowStepsStatus.step1 === "active" && (
                          <div className="mt-4">
                            <button
                              type="button"
                              onClick={handleSendToService}
                              disabled={flowStatusLoading}
                              className="primary-btn px-4 py-2 text-xs font-semibold cursor-pointer shadow-md"
                            >
                              {flowStatusLoading ? "Sevk Ediliyor..." : "Cihazı İç Servise Sat (Sevk Et)"}
                            </button>
                          </div>
                        )}
                        {flowStepsStatus.step1 === "completed" && (
                          <div className="text-xs text-slate-500 mt-2 bg-slate-100/50 p-2 rounded-lg border border-slate-200/50 w-fit font-medium flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Cihaz teknik servise sevk edildi.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Servisten Geri Satın Al */}
                  <div className={`panel p-5 bg-white border transition-all duration-300 relative ${
                    flowStepsStatus.step2 === "completed"
                      ? "border-slate-200 bg-slate-50/20"
                      : flowStepsStatus.step2 === "active"
                      ? "border-blue-600/40 shadow-sm bg-white"
                      : "opacity-60 bg-slate-50/50"
                  }`}>
                    <div className="flex gap-3 items-start">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        flowStepsStatus.step2 === "completed"
                          ? "bg-blue-50 text-blue-600 border border-blue-100"
                          : flowStepsStatus.step2 === "active"
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}>2</div>

                      <div className="flex-1">
                        <div className="flex justify-between items-start flex-wrap gap-2">
                          <h4 className="m-0 text-xs font-bold text-slate-800">
                            Onarımdan geri al
                          </h4>
                          {flowStepsStatus.step2 === "completed" ? (
                            <span className="text-blue-600 bg-blue-50 border border-blue-200 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              Geri Alındı
                            </span>
                          ) : flowStepsStatus.step2 === "active" ? (
                            <span className="text-blue-600 bg-blue-50 border border-blue-200 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                              Geri Alım Bekliyor
                            </span>
                          ) : (
                            <span className="text-slate-500 bg-slate-100 border border-slate-200 text-xs font-semibold px-2 py-0.5 rounded-full">
                              Kilitli
                            </span>
                          )}
                        </div>
                        <p className="m-0 text-slate-500 text-xs mt-0.5">Teknik servisin onararak size geri sattığı fiyatı girin. Aradaki fark otomatik olarak cihaz maliyetine eklenecektir.</p>

                        {(flowStepsStatus.step2 === "active" || flowStepsStatus.step2 === "completed") && (
                          <div className="mt-4 flex flex-col gap-3">
                            {flowStepsStatus.step2 === "active" && (
  <form onSubmit={handleBuybackFromService} className="max-w-xl flex flex-col gap-3">
    <div className="flex gap-3 items-end">
      <div className="flex-1 flex flex-col gap-1">
        <span className="text-slate-700 text-xs font-bold">Geri Satın Alma Fiyatı (TL)</span>
        <input
          type="number"
          min={Number(selectedItem.purchasePrice)}
          className="field text-xs w-full py-2"
          placeholder="Örn: 32000"
          value={flowBuybackPrice}
          onChange={(e) => setFlowBuybackPrice(e.target.value)}
          disabled={flowStatusLoading}
        />
      </div>
      <button
        type="submit"
        disabled={flowStatusLoading || !flowBuybackPrice}
        className="primary-btn py-2 px-4 text-xs font-bold cursor-pointer"
      >
        {flowStatusLoading ? "İşlem yapılıyor..." : "Geri Satın Al"}
      </button>
    </div>

    <div className="flex flex-col gap-1.5">
      <span className="text-slate-700 text-xs font-bold">Yapılan İşlemler</span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {serviceOperationOptions.map((operation) => (
          <label
            key={operation}
            className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
          >
            <input
              type="checkbox"
              checked={flowServiceOperations.includes(operation)}
              onChange={() => handleToggleServiceOperation(operation)}
              disabled={flowStatusLoading}
            />
            <span>{operation}</span>
          </label>
        ))}
      </div>
    </div>

    <div className="flex flex-col gap-1">
      <span className="text-slate-700 text-xs font-bold">Servis Notu</span>
      <textarea
        className="field text-xs w-full min-h-[88px] resize-y"
        placeholder="Bu geri alım için not ekleyin..."
        value={flowServiceNote}
        onChange={(e) => setFlowServiceNote(e.target.value)}
        disabled={flowStatusLoading}
      />
    </div>
  </form>
)}

                            {flowStepsStatus.step2 === "completed" && (
                              <div className="text-xs text-slate-650 bg-slate-100/50 p-2.5 rounded-lg border border-slate-200/50 w-fit flex flex-col gap-1">
                                <div>Geri Satın Alma Bedeli: <strong>{flowTotals.total.toLocaleString("tr-TR")} TL</strong></div>
                                <div>Yansıyan Servis Maliyeti: <strong className="text-amber-700">+{flowTotals.addedCost.toLocaleString("tr-TR")} TL</strong></div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Vitrin Listeleme Fiyatı */}
                  <div className={`panel p-5 bg-white border transition-all duration-300 relative ${
                    flowStepsStatus.step3 === "completed"
                      ? "border-slate-200 bg-slate-50/20"
                      : flowStepsStatus.step3 === "active"
                      ? "border-blue-600/40 shadow-sm bg-white"
                      : "opacity-60 bg-slate-50/50"
                  }`}>
                    <div className="flex gap-3 items-start">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        flowStepsStatus.step3 === "completed"
                          ? "bg-blue-50 text-blue-600 border border-blue-100"
                          : flowStepsStatus.step3 === "active"
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}>3</div>

                      <div className="flex-1">
                        <div className="flex justify-between items-start flex-wrap gap-2">
                          <h4 className="m-0 text-xs font-bold text-slate-800">
                            Satış fiyatını belirle
                          </h4>
                          {flowStepsStatus.step3 === "active" ? (
                            <span className="text-amber-700 bg-amber-50 border border-amber-200 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Fiyat Belirleme Aktif
                            </span>
                          ) : flowStepsStatus.step3 === "completed" ? (
                            <span className="text-blue-600 bg-blue-50 border border-blue-200 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              Satışta / Vitrinde
                            </span>
                          ) : (
                            <span className="text-slate-500 bg-slate-100 border border-slate-200 text-xs font-semibold px-2 py-0.5 rounded-full">
                              Kilitli
                            </span>
                          )}
                        </div>
                        <p className="m-0 text-slate-500 text-xs mt-0.5">Onarılmış cihazın vitrinde yer alacağı nihai perakende liste satış fiyatını belirleyin.</p>

                        {(flowStepsStatus.step3 === "active" || flowStepsStatus.step3 === "completed") && (
                          <div className="mt-4 flex flex-col gap-4">
                            <form onSubmit={handleUpdateSalePrice} className="flex gap-3 items-end max-w-md">
                              <div className="flex-1 flex flex-col gap-1.5">
                                <span className="text-slate-700 text-xs font-bold">Vitrin Satış Fiyatı (TL)</span>
                                <input
                                  type="number"
                                  min={1}
                                  className="field text-xs w-full py-2"
                                  placeholder="Satış Fiyatı girin..."
                                  value={flowSalePrice}
                                  onChange={(e) => setFlowSalePrice(e.target.value)}
                                  disabled={flowStatusLoading}
                                />
                              </div>
                              <button
                                type="submit"
                                className="primary-btn py-2 px-4 text-xs font-bold cursor-pointer"
                                disabled={flowStatusLoading}
                              >
                                Fiyatı Güncelle & Listele
                              </button>
                            </form>

                            {/* Margin and Profit analysis */}
                            <div className="grid grid-cols-2 gap-3 border border-slate-200 p-3 rounded-lg bg-slate-50/50 text-xs">
                              <div>
                                <span className="text-slate-500">Nihai Maliyet:</span>
                                <p className="m-0 text-slate-800 font-bold tabular-nums mt-0.5">{flowTotals.total.toLocaleString("tr-TR")} TL</p>
                              </div>
                              <div>
                                <span className="text-slate-500">Belirlenen Satış:</span>
                                <p className="m-0 text-slate-800 font-bold tabular-nums mt-0.5">{flowTotals.sale.toLocaleString("tr-TR")} TL</p>
                              </div>
                              <div className="col-span-2 border-t border-slate-200 pt-2">
                                <span className="text-slate-500">Net Kâr Potansiyeli:</span>
                                <p className={`m-0 font-bold tabular-nums mt-0.5 ${flowTotals.profit >= 0 ? "text-blue-600" : "text-rose-600"}`}>
                                  {flowTotals.profit.toLocaleString("tr-TR")} TL (%{flowTotals.margin.toFixed(1)})
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Financial & Cost Timeline Card */}
              <div className="md:col-span-5 flex flex-col gap-6">
                {/* Cost Breakdown Card */}
                <div className="panel p-5">
                  <h2 className="panel-title">Maliyet ve kâr</h2>
                  <dl className="mt-3 grid gap-2 text-sm">
                    {[
                      ["Alış maliyeti", flowTotals.initial],
                      ["Onarım maliyeti", flowTotals.addedCost],
                      ["Toplam maliyet", flowTotals.total],
                      ["Satış fiyatı", flowTotals.sale],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-3">
                        <dt className="text-slate-600">{label}</dt>
                        <dd className="font-semibold tabular-nums text-slate-900">{Number(value).toLocaleString("tr-TR")} TL</dd>
                      </div>
                    ))}
                  </dl>
                  <dl className="figure mt-4 border-t border-slate-200 pt-4">
                    <dt>Beklenen kâr</dt>
                    <dd className={flowTotals.profit < 0 ? "!text-red-700" : ""}>{flowTotals.profit.toLocaleString("tr-TR")} TL</dd>
                    <p>Satış fiyatının %{flowTotals.margin.toFixed(1).replace(".", ",")} kadarı</p>
                  </dl>
                </div>

                {/* Chronological Cost Timeline */}
                <div className="panel p-5 bg-white border border-slate-200 flex flex-col gap-4">
                  <h3 className="m-0 text-sm font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
                    <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Maliyet geçmişi
                  </h3>
                  
                  <div className="flex flex-col relative pl-4 border-l border-slate-200 ml-2 gap-5 py-1">
                    {costEvents.length === 0 ? (
                      <div className="text-xs text-slate-500 italic">Maliyet hareketi kaydı bulunamadı.</div>
                    ) : (
                      costEvents.map((ev) => (
                        <div key={ev.id} className="relative">
                          <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-400" />
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-slate-500 tabular-nums">{new Date(ev.createdAt).toLocaleString("tr-TR")}</span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${getEventTypeColor(ev.type)}`}>
                                {getEventTypeName(ev.type)}
                              </span>
                              {ev.amount > 0 && (
                                <span className="text-xs font-bold text-slate-800">
                                  {Number(ev.amount).toLocaleString("tr-TR")} TL
                                </span>
                              )}
                            </div>
                            {ev.note && <p className="m-0 text-xs text-slate-600 font-medium">{ev.note}</p>}
                            {ev.referenceNo && (
                              <span className="text-xs text-slate-500 tabular-nums">Ref No: {ev.referenceNo}</span>
                            )}
                            <div className="text-xs text-slate-500 font-semibold border-t border-slate-100 pt-1.5 mt-0.5">
                              Yeni Birim Maliyet: <strong className="text-slate-800">{Number(ev.unitCostAfter).toLocaleString("tr-TR")} TL</strong>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Dashboard Welcome / Info State */
            <div className="panel p-8 bg-white border border-slate-200/80 rounded-xl flex flex-col gap-6 relative overflow-hidden">
              
              <div>
                <h2 className="panel-title">Nasıl çalışır?</h2>
                <ol className="mt-3 grid list-decimal gap-2 pl-5 text-sm text-slate-700">
                  <li><b className="font-semibold text-slate-900">Servise gönderin.</b> Cihaz, alış maliyetiyle kendi servisinize geçer.</li>
                  <li><b className="font-semibold text-slate-900">Onarımdan geri alın.</b> Onarım tutarı cihazın maliyetine eklenir.</li>
                  <li><b className="font-semibold text-slate-900">Satış fiyatını girin.</b> Cihaz kasa ekranında satışa hazır olur.</li>
                </ol>
                <p className="mt-4 text-sm text-slate-600">Başlamak için listeden bir cihaz seçin.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}




