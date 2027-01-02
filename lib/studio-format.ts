import { dateOnly, daysBetween } from "@/lib/studio-date";

export function formatMoney(amount: number): string {
  const whole = Number.isInteger(amount);
  return `${amount.toLocaleString("tr-TR", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })} TL`;
}

export function formatDate(value: string | null | undefined): string {
  const day = dateOnly(value);
  if (!day) return "";
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day));
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  }).format(date);
}

/** "bugün", "yarın", "12 gün sonra", "3 gün önce" */
export function relativeDay(today: string, day: string): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "bugün";
  if (diff === 1) return "yarın";
  if (diff === -1) return "dün";
  return diff > 0 ? `${diff} gün sonra` : `${-diff} gün önce`;
}

/** Türkçe karakter ve büyük/küçük harf farkı gözetmeden arama için. */
export function searchKey(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");
}
