import type { Metadata } from "next";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export const metadata: Metadata = {
  title: "Yardım Merkezi | VibeGSM Kurulum ve Kullanım Rehberi",
  description:
    "VibeGSM kurulumu, POS satışı, stok aktarımı, servis kabulü ve veresiye takibi için adım adım yardım makaleleri.",
  alternates: { canonical: "/yardim" },
  openGraph: {
    title: "Yardım Merkezi | VibeGSM",
    description: "Kurulum ve günlük kullanım için pratik rehberler.",
    url: `${BASE_URL}/yardim`,
  },
};

export default function YardimLayout({ children }: { children: React.ReactNode }) {
  return children;
}
