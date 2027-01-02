/** Kayıtlarda saklanan kodların ekranda görünen adları. */
const STATUS: Record<string, string> = {
  // Kaydın var olmasından fazlasını söylemeyen kodlar ekranda yazılmaz.
  OK: "",
  RECEIVED: "Teslim alındı",
  IN_PROGRESS: "Tamirde",
  WAITING_PART: "Parça bekliyor",
  READY: "Hazır",
  DELIVERED: "Teslim edildi",
  CANCELED: "İptal",
  DRAFT: "Teklif verildi",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  COMPLETED: "Tamamlandı",
  CASH: "Nakit",
  CREDIT_CARD: "Kart",
  ON_ACCOUNT: "Veresiye",
  DEBIT: "Borç",
  CREDIT: "Tahsilat",
  AÇIK: "Açık",
  KAPALI: "Kapandı",
  IN_STOCK: "Stokta",
  PURCHASE_EXTERNAL: "Dışarıdan alış",
  INTERNAL_SELL_TO_SERVICE: "Servise aktarım",
  SERVICE_COST_LABOR: "İşçilik",
  SERVICE_COST_PART: "Parça",
  INTERNAL_BUYBACK_FROM_SERVICE: "Servisten dönüş",
  MANUAL_ADJUSTMENT: "Elle düzeltme",
  STOCK_CREATE: "Stok girişi",
  STOCK_UPDATE: "Stok güncellendi",
  STOCK_DELETE: "Stoktan silindi",
};

export const recordStatusLabel = (code: string | null | undefined) => (code ? (STATUS[code] ?? code) : "");

/** Tamir notu, cihaz kontrol listesiyle birlikte JSON olarak saklanır; ekranda yalnız yazılan not görünür. */
export function repairNoteText(value: string | null | undefined): string {
  const text = value?.trim() ?? "";
  if (text === "-") return "";
  if (!text.startsWith("{")) return text;
  try {
    return String(JSON.parse(text).note ?? "");
  } catch {
    return text;
  }
}

/** Kasa hareketinin okunur açıklaması; köşeli parantezli iç etiketler gösterilmez. */
export function transactionText(t: { type: string; transactionNo: string; note?: string | null }): string {
  const note = (t.note ?? "").replace(/^(\s*\[[^\]]*\])+/, "").replace(/^Hizli satış checkout.*/s, "").trim();
  return note || `${t.type === "EXPENSE" ? "Gider" : "Satış"}, ${t.transactionNo}`;
}
