"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type Branch = { id: string; name: string };
type Product = { id: string; name: string };
type Movement = { id: string; transactionNo: string; type: "INCOME" | "EXPENSE"; totalAmount: number; note: string | null; createdAt: string; branchId?: string | null; branch?: Branch | null };

export default function WholesalePage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [action, setAction] = useState<"EXTERNAL_PURCHASE" | "EXTERNAL_SALE" | "INTERNAL_TRANSFER">("EXTERNAL_PURCHASE");
  const [productId, setProductId] = useState("");
  const [newProductMode, setNewProductMode] = useState(false);
  const [newProductName, setNewProductName] = useState("");
  const [sourceBranchId, setSourceBranchId] = useState("");
  const [targetBranchId, setTargetBranchId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const total = useMemo(() => Number(quantity || 0) * Number(unitPrice || 0), [quantity, unitPrice]);
  const todayMovements = useMemo(() => movements.filter((m) => new Date(m.createdAt).toDateString() === new Date().toDateString()), [movements]);
  const todayVolume = useMemo(() => todayMovements.reduce((sum, m) => sum + Number(m.totalAmount || 0), 0), [todayMovements]);

  async function fetchData() {
    const res = await fetch("/api/wholesale");
    const json = await res.json();
    setBranches(json.branches || []);
    setProducts(json.products || []);
    setMovements(json.movements || []);
    setLoaded(true);
    if (!sourceBranchId && (json.branches || []).length) setSourceBranchId(json.branches[0].id);
    if (!targetBranchId && (json.branches || []).length > 1) setTargetBranchId(json.branches[1].id);
  }

  useEffect(() => { void fetchData(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (newProductMode && !newProductName.trim()) {
      toast.error("Yeni ürün adı zorunludur.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/wholesale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          productId: newProductMode ? "" : productId,
          newProductName: newProductMode ? newProductName.trim() : "",
          sourceBranchId,
          targetBranchId,
          quantity: Number(quantity),
          unitPrice: Number(unitPrice),
          invoiceNo,
          note,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "İşlem başarısız");
      toast.success("Toptan işlem kaydedildi.");
      setNote("");
      setInvoiceNo("");
      setNewProductName("");
      setNewProductMode(false);
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız");
    } finally {
      setSaving(false);
    }
  }

  const actionOptions: { value: typeof action; label: string }[] = [
    { value: "EXTERNAL_PURCHASE", label: "Toptan alış" },
    { value: "EXTERNAL_SALE", label: "Toptan satış" },
    { value: "INTERNAL_TRANSFER", label: "Şubeler arası" },
  ];
  const branchOptions = (
    <>
      <option value="">Şube seçin</option>
      {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </>
  );

  const movementTypeLabel = (t: Movement["type"]) => (t === "INCOME" ? "Gelir" : "Gider");
  const movementBadgeClass = (t: Movement["type"]) =>
    t === "INCOME" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200";

  return (
    <section className="space-y-5">
      <div className="page-head">
        <div>
          <h1>Toptan Alım Satım</h1>
          <p>
            Bugün {todayMovements.length} işlem, toplam {todayVolume.toLocaleString("tr-TR")} TL.
          </p>
        </div>
      </div>

      <form className="panel grid gap-4 p-5" onSubmit={submit}>
        <div className="segments justify-self-start" role="group" aria-label="İşlem türü">
          {actionOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={action === opt.value}
              onClick={() => {
                setAction(opt.value);
                if (opt.value !== "EXTERNAL_PURCHASE") setNewProductMode(false);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="form-label">
            Ürün
            {newProductMode ? (
              <input className="field" placeholder="Yeni ürünün adı" value={newProductName} onChange={(e) => setNewProductName(e.target.value)} required />
            ) : (
              <select className="field" value={productId} onChange={(e) => setProductId(e.target.value)} required>
                <option value="">{loaded && products.length === 0 ? "Kayıtlı ürün yok" : "Ürün seçin"}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
          </label>
          {action !== "EXTERNAL_PURCHASE" && (
            <label className="form-label">
              {action === "EXTERNAL_SALE" ? "Hangi şubeden çıkacak" : "Gönderen şube"}
              <select className="field" value={sourceBranchId} onChange={(e) => setSourceBranchId(e.target.value)} required>{branchOptions}</select>
            </label>
          )}
          {action !== "EXTERNAL_SALE" && (
            <label className="form-label">
              {action === "EXTERNAL_PURCHASE" ? "Hangi şubeye girecek" : "Alan şube"}
              <select className="field" value={targetBranchId} onChange={(e) => setTargetBranchId(e.target.value)} required>{branchOptions}</select>
            </label>
          )}
          <label className="form-label">
            Adet
            <input className="field" type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          </label>
          <label className="form-label">
            Birim fiyat (TL)
            <input className="field" type="number" min={0} step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required />
          </label>
          <label className="form-label">
            Fatura ya da belge no
            <input className="field" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
          </label>
          <label className="form-label">
            Not
            <input className="field" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>

        {action === "EXTERNAL_PURCHASE" && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={newProductMode} onChange={(e) => setNewProductMode(e.target.checked)} />
            Bu ürün henüz stok listemde yok, yeni ürün olarak ekle
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Toplam <b className="ml-1 text-lg text-slate-900">{total.toLocaleString("tr-TR")} TL</b>
          </p>
          <button className="primary-btn" disabled={saving}>{saving ? "Kaydediliyor…" : "İşlemi kaydet"}</button>
        </div>
      </form>

      <div className="panel overflow-hidden">
        {movements.length === 0 ? (
          <div className="empty-box">Henüz toptan işlem yok.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full">
              <thead>
                <tr>
                  <th className="text-xs">Tarih</th>
                  <th className="text-xs">No</th>
                  <th className="text-xs">Tip</th>
                  <th className="text-xs">Şube</th>
                  <th className="text-xs">Tutar</th>
                  <th className="text-xs">Not</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="text-xs text-slate-600 whitespace-nowrap tabular-nums">{new Date(m.createdAt).toLocaleString("tr-TR")}</td>
                    <td className="text-xs tabular-nums text-slate-600">{m.transactionNo}</td>
                    <td className="text-xs">
                      <span className={`px-2 py-0.5 rounded-full border text-xs font-bold ${movementBadgeClass(m.type)}`}>
                        {movementTypeLabel(m.type)}
                      </span>
                    </td>
                    <td className="text-xs text-slate-600 font-semibold">{m.branch?.name || branches.find((b) => b.id === m.branchId)?.name || "-"}</td>
                    <td className="text-xs font-bold text-slate-900 tabular-nums">{Number(m.totalAmount).toLocaleString("tr-TR")} TL</td>
                    <td className="text-xs text-slate-600 max-w-[240px] truncate" title={m.note || undefined}>{m.note || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
