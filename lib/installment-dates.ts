import { addMonths } from "@/lib/studio-date";

/** Her ay aynı gün; ayın o günü yoksa o ayın son günü. Böylece bir aya iki taksit düşmez. */
export function installmentDueDates(firstDueDate: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(firstDueDate, i));
}

/** Öğle saati yazılır ki gün, saat dilimi değişince kaymasın. */
export const dueDateIso = (date: string) => `${date}T09:00:00.000Z`;
