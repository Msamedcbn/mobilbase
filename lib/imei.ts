/** 15 haneli IMEI'nin son hanesi, ilk 14 haneden hesaplanan denetim rakamıdır (Luhn). */
export function isValidImei(value: string): boolean {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{15}$/.test(digits) || /^0+$/.test(digits)) return false;
  const sum = [...digits].reduce((total, char, index) => {
    const doubled = index % 2 === 1 ? Number(char) * 2 : Number(char);
    return total + (doubled > 9 ? doubled - 9 : doubled);
  }, 0);
  return sum % 10 === 0;
}
