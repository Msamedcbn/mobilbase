"use client";

import { useState } from "react";
import { toast } from "sonner";

const inputClass =
  "w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
const labelClass = "block text-xs font-semibold text-slate-600 mb-2";

/**
 * Kasadan ayrılmadan stok kartı açar. Kataloğu boş bir mağazanın ilk satışını
 * yapabilmesi için ad, fiyat ve adet yeterlidir; barkod verilmezse üretilir.
 */
export default function PosQuickProductModal({
  initialText,
  onClose,
  onCreated,
}: {
  initialText: string;
  onClose: () => void;
  onCreated: (barcode: string) => Promise<void>;
}) {
  const looksLikeBarcode = /^\d{6,}$/.test(initialText.trim());
  const [name, setName] = useState(looksLikeBarcode ? "" : initialText.trim());
  const [barcode, setBarcode] = useState(looksLikeBarcode ? initialText.trim() : "");
  const [salePrice, setSalePrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const price = Number(salePrice);
    const count = Number(quantity);
    if (!name.trim()) return toast.error("Ürün adını girin.");
    if (!(price > 0)) return toast.error("Satış fiyatı 0'dan büyük olmalıdır.");
    if (!Number.isInteger(count) || count < 1) return toast.error("Adet en az 1 olmalıdır.");

    setSaving(true);
    try {
      const res = await fetch("/api/stock-items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: barcode.trim() || `HZL-${Date.now()}`,
          name: name.trim(),
          category: "Genel",
          quantity: count,
          salePrice: price,
          purchasePrice: 0,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Ürün eklenemedi.");
      await onCreated(json.sku);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Ürün eklenemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="quick-product-title" className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 max-h-full overflow-y-auto">
        <div>
          <h3 id="quick-product-title" className="text-xl font-bold text-slate-900">Hızlı ürün ekle</h3>
          <p className="text-sm text-slate-500 mt-1">Ürün stoğa kaydedilir ve sepete eklenir.</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="qp-name" className={labelClass}>Ürün adı *</label>
            <input id="qp-name" className={inputClass} placeholder="örn. Silikon kılıf" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="qp-price" className={labelClass}>Satış fiyatı (TL) *</label>
              <input id="qp-price" type="number" inputMode="decimal" min="0" step="0.01" className={inputClass} value={salePrice} onChange={(e) => setSalePrice(e.target.value)} />
            </div>
            <div>
              <label htmlFor="qp-qty" className={labelClass}>Stok adedi *</label>
              <input id="qp-qty" type="number" inputMode="numeric" min="1" step="1" className={inputClass} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="qp-barcode" className={labelClass}>Barkod (isteğe bağlı)</label>
            <input id="qp-barcode" className={inputClass} placeholder="Boş bırakırsanız otomatik verilir" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-500 hover:text-slate-900 transition-colors">
              Vazgeç
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors">
              {saving ? "Kaydediliyor..." : "Kaydet ve sepete ekle"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
