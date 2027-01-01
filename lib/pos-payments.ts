export type PosPaymentLine = {
  method: "CASH" | "CREDIT_CARD" | "ON_ACCOUNT" | "INSTALLMENT";
  amount: number;
  bankAccountId?: string;
  installmentCount?: number;
  interestRate?: number;
};

const EPSILON = 0.01;

export function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * "Satışı Tamamla" anında gönderilecek ödeme bacaklarını belirler.
 *
 * `pending`, ekranda seçili yöntem ve tutar alanındaki değerdir; kasiyer
 * "Ödemeyi Ekle"ye basmamış olabilir. Kalanı tam karşılıyorsa son bacak olarak
 * eklenir, karşılamıyorsa sessizce tam tutar tahsil edilmek yerine hata döner.
 */
export function resolvePayments(
  total: number,
  payments: PosPaymentLine[],
  pending: PosPaymentLine,
): { payments: PosPaymentLine[] } | { error: string } {
  const due = roundMoney(total);
  if (due <= 0) return { error: "Satış tutarı 0'dan büyük olmalıdır" };

  const paid = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
  const remaining = roundMoney(due - paid);

  if (remaining < -EPSILON) {
    return { error: "Eklenen ödemeler satış tutarını aşıyor. Ödemeleri silip yeniden girin" };
  }
  if (remaining <= EPSILON) return { payments };

  if (Math.abs(pending.amount - remaining) <= EPSILON) {
    return { payments: [...payments, { ...pending, amount: remaining }] };
  }
  return {
    error: `Kalan tutar ${remaining.toLocaleString("tr-TR")} TL. Parçalı ödeme için tutarı girip "Ödemeyi Ekle"ye basın`,
  };
}
