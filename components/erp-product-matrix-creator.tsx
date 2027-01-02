"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

type CategoryOption = {
  id: string;
  name: string;
  prefix: string;
  requiresSerialNumber: boolean;
};

const CATEGORIES: CategoryOption[] = [
  { id: "Telefon", name: "Telefon & Tablet", prefix: "TEL", requiresSerialNumber: true },
  { id: "Aksesuar", name: "Aksesuar & Kılıf", prefix: "AKS", requiresSerialNumber: false },
  { id: "Yedek Parça", name: "Yedek Parça & Ekran", prefix: "PAR", requiresSerialNumber: false },
  { id: "Elektronik", name: "Bilgisayar & Diğer", prefix: "ELK", requiresSerialNumber: false },
];

const STORAGE_PRESETS = ["64GB", "128GB", "256GB", "512GB", "1TB"];
const COLOR_PRESETS = ["Siyah", "Beyaz", "Mavi", "Doğal Titanyum", "Uzay Siyahı", "Yeşil", "Şeffaf"];

export function ErpProductMatrixCreator({
  isOpen,
  onClose,
  onCreated,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCategory, setSelectedCategory] = useState<CategoryOption>(CATEGORIES[0]);
  const [brand, setBrand] = useState("Apple");
  const [model, setModel] = useState("");
  const [customName, setCustomName] = useState("");
  
  // Matrix Variant Choices
  const [selectedStorages, setSelectedStorages] = useState<string[]>(["128GB", "256GB"]);
  const [selectedColors, setSelectedColors] = useState<string[]>(["Siyah", "Doğal Titanyum"]);
  const [customColor, setCustomColor] = useState("");
  
  // Global Prices for Matrix
  const [basePurchasePrice, setBasePurchasePrice] = useState("0");
  const [baseSalePrice, setBaseSalePrice] = useState("0");
  const [initialStock, setInitialStock] = useState("0");

  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const toggleStorage = (item: string) => {
    setSelectedStorages((prev) =>
      prev.includes(item) ? prev.filter((s) => s !== item) : [...prev, item]
    );
  };

  const toggleColor = (item: string) => {
    setSelectedColors((prev) =>
      prev.includes(item) ? prev.filter((c) => c !== item) : [...prev, item]
    );
  };

  const addCustomColor = () => {
    if (!customColor.trim()) return;
    if (!selectedColors.includes(customColor.trim())) {
      setSelectedColors((prev) => [...prev, customColor.trim()]);
    }
    setCustomColor("");
  };

  // Compute combinations
  const generatedVariants: Array<{ name: string; storage: string; color: string; sku: string }> = [];
  if (selectedCategory.id === "Telefon") {

    const storages = selectedStorages.length > 0 ? selectedStorages : [""];
    const colors = selectedColors.length > 0 ? selectedColors : [""];
    for (const s of storages) {
      for (const c of colors) {
        const fullTitle = [brand.trim(), model.trim(), s, c].filter(Boolean).join(" ");
        const sku = `TEL-${cleanString(brand)}-${cleanString(model)}-${cleanString(s)}-${cleanString(c)}`.replace(/-+/g, "-");
        generatedVariants.push({ name: fullTitle, storage: s, color: c, sku });
      }
    }
  } else {
    const titleBase = customName.trim() || [brand.trim(), model.trim()].filter(Boolean).join(" ");
    const colors = selectedColors.length > 0 ? selectedColors : ["Standard"];
    for (const c of colors) {
      const fullTitle = c === "Standard" ? titleBase : `${titleBase} (${c})`;
      const sku = `${selectedCategory.prefix}-${cleanString(brand || "GENEL")}-${cleanString(titleBase)}-${cleanString(c)}`.replace(/-+/g, "-");
      generatedVariants.push({ name: fullTitle, storage: "", color: c === "Standard" ? "" : c, sku });
    }
  }

  async function handleBatchCreate() {
    if (selectedCategory.id === "Telefon" && (!brand.trim() || !model.trim())) {
      toast.error("Lütfen Marka ve Model adını girin.");
      return;
    }
    if (selectedCategory.id !== "Telefon" && !customName.trim() && !model.trim()) {
      toast.error("Lütfen Ürün Adı girin.");
      return;
    }
    if (generatedVariants.length === 0) {
      toast.error("Üretilecek en az 1 varyant oluşturulmalıdır.");
      return;
    }

    setSaving(true);
    let successCount = 0;

    try {
      for (const variant of generatedVariants) {
        const res = await fetch("/api/products?catalog=true", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sku: variant.sku,
            barcode: variant.sku,
            name: variant.name,
            category: selectedCategory.id,
            brand: brand.trim() || null,
            model: model.trim() || null,
            variantColor: variant.color || null,
            variantStorage: variant.storage || null,
            purchasePrice: Number(basePurchasePrice || 0),
            salePrice: Number(baseSalePrice || 0),
            stock: Number(initialStock || 0),
            isCatalog: true,
            requiresSerialNumber: selectedCategory.requiresSerialNumber,
          }),
        });

        if (res.ok) successCount++;
      }

      toast.success(`Tebrikler! ${successCount} adet varyant ürün kartı ERP kataloğuna eklendi.`);
      onCreated();
      onClose();
    } catch {
      toast.error("Varyantlar eklenirken bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Renk ve hafızaya göre ürün ekle</h2>
              <p className="text-xs text-slate-600">Seçtiğiniz her renk ve hafıza için ayrı ürün kartı açılır.</p>
            </div>
          </div>
          <button type="button" aria-label="Kapat" onClick={onClose} className="w-8 h-8 rounded-full border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Wizard Steps indicator */}
        <div className="flex border-b border-slate-100 bg-slate-50/40 px-6 py-2 gap-4 text-xs font-bold">
          <button onClick={() => setStep(1)} className={`flex items-center gap-2 pb-1 border-b-2 transition-all ${step === 1 ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500"}`}>
            <span>Kategori</span>
          </button>
          <button onClick={() => setStep(2)} className={`flex items-center gap-2 pb-1 border-b-2 transition-all ${step === 2 ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500"}`}>
            <span>Seçenekler</span>
          </button>
          <button onClick={() => setStep(3)} className={`flex items-center gap-2 pb-1 border-b-2 transition-all ${step === 3 ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500"}`}>
            <span>Fiyat ({generatedVariants.length})</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {step === 1 && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-800">Kategori seçin</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat)}
                    className={`p-5 rounded-xl border text-center transition-all flex flex-col items-center gap-3 cursor-pointer ${
                      selectedCategory.id === cat.id
                        ? "border-blue-600 bg-blue-50/50 shadow-md ring-2 ring-blue-500/20"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-800">{cat.name}</span>
                  </button>
                ))}
              </div>

              <div className="pt-4 flex justify-end">
                <button onClick={() => setStep(2)} className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md">
                  Devam et
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <h4 className="text-xs font-bold text-slate-700 ">Ürün</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-500 block mb-1">Marka</label>
                    <input
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                      placeholder="örn. Apple, Samsung, Anker"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                    />
                  </div>
                  {selectedCategory.id === "Telefon" ? (
                    <div>
                      <label className="text-xs font-bold text-slate-500 block mb-1">Model</label>
                      <input
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                        placeholder="örn. iPhone 15 Pro, Galaxy S24"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="text-xs font-bold text-slate-500 block mb-1">Ürün adı</label>
                      <input
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                        placeholder="örn. MagSafe Şarj Cihazı 20W"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Variant Matrix Checkboxes */}
              {selectedCategory.id === "Telefon" && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">Hafıza</label>
                  <div className="flex flex-wrap gap-2">
                    {STORAGE_PRESETS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleStorage(s)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                          selectedStorages.includes(s)
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">Renk</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleColor(c)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                        selectedColors.includes(c)
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 max-w-xs pt-2">
                  <input
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                    placeholder="Özel renk ekle..."
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                  />
                  <button type="button" onClick={addCustomColor} className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-xl">Ekle</button>
                </div>
              </div>

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button onClick={() => setStep(1)} className="px-4 py-2 text-slate-600 text-xs font-bold">Geri</button>
                <button onClick={() => setStep(3)} className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md">
                  Fiyata geç ({generatedVariants.length} ürün)
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Alış fiyatı (TL)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold"
                    value={basePurchasePrice}
                    onChange={(e) => setBasePurchasePrice(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Satış fiyatı (TL)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold"
                    value={baseSalePrice}
                    onChange={(e) => setBaseSalePrice(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Stok adedi</label>
                  <input
                    type="number"
                    min="0"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold"
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800">Eklenecek ürünler ({generatedVariants.length})</h4>
                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                  {generatedVariants.map((v, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <strong className="text-slate-900 block">{v.name}</strong>
                        <span className="text-xs tabular-nums text-slate-500">{v.sku}</span>
                      </div>
                      <span className="px-2 py-1 rounded bg-slate-100 text-slate-600 text-xs font-bold">
                        {selectedCategory.id}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button onClick={() => setStep(2)} className="px-4 py-2 text-slate-600 text-xs font-bold">Geri</button>
                <button
                  onClick={handleBatchCreate}
                  disabled={saving}
                  className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-lg disabled:opacity-50"
                >
                  {saving ? "Oluşturuluyor..." : `${generatedVariants.length} ürünü ekle`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function cleanString(str: string): string {
  if (!str) return "";
  return str
    .trim()
    .toUpperCase()
    .replace(/Ğ/g, "G")
    .replace(/Ü/g, "U")
    .replace(/Ş/g, "S")
    .replace(/İ/g, "I")
    .replace(/Ö/g, "O")
    .replace(/Ç/g, "C")
    .replace(/[^A-Z0-9-]/g, "");
}
