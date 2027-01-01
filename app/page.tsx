import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export const metadata: Metadata = {
  title: "VibeGSM | Telefoncu Yazılımı ve Teknik Servis Programı",
  description:
    "Telefon bayileri için IMEI stok takibi, barkodlu POS, 15 noktalı teknik servis kabulü, veresiye takibi ve 2. el buyback sözleşmesi tek panelde. 7 gün ücretsiz deneyin.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "VibeGSM | Excel ve WhatsApp karmaşasını tek sistemde bitirin",
    description:
      "Satış, teknik servis, stok, ikinci el ve tahsilatı birleştiren telefoncu yönetim yazılımı. Çoklu şube desteği, Türkçe yerli destek.",
    url: BASE_URL,
    type: "website",
  },
};

export default function HomePage() {
  return <LandingPage />;
}
