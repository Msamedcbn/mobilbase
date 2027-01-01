export type WhatsAppContact = {
  role: string;
  /** Düğme metni: "Kime yazılıyor" açıkça görünsün. */
  cta: string;
  number: string;
};

export const MARKETING_CONTACT: WhatsAppContact = {
  role: "Pazarlama Uzmanı",
  cta: "Pazarlama Uzmanına Yazın",
  number: "905454403452",
};

export const DEVELOPER_CONTACT: WhatsAppContact = {
  role: "Geliştirici",
  cta: "Geliştiriciye Yazın",
  number: "905525751101",
};

/** Sitede gösterilen sıra. Numara veya unvan değişirse yalnızca bu dosya güncellenir. */
export const WHATSAPP_CONTACTS = [MARKETING_CONTACT, DEVELOPER_CONTACT];

export function whatsAppHref(contact: WhatsAppContact, message?: string) {
  const base = `https://wa.me/${contact.number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
