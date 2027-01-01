import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export const metadata: Metadata = {
  title: "Şehirlere Göre Telefoncu Yazılımı | Türkiye Geneli GSM Bayi Çözümleri",
  description:
    "İstanbul, Ankara, İzmir dahil 20 şehirde telefon bayileri ve teknik servisler için bulut stok, POS, IMEI takibi ve veresiye yönetimi. Şehrinizi seçin.",
  alternates: { canonical: "/sehirler" },
  openGraph: {
    title: "Şehirlere Göre Telefoncu Yazılımı | VibeGSM",
    description: "20 şehirde GSM dükkanları için yerel yönetim çözümleri.",
    url: `${BASE_URL}/sehirler`,
  },
};

const CITIES = [
  { slug: "istanbul", name: "İstanbul" },
  { slug: "ankara", name: "Ankara" },
  { slug: "izmir", name: "İzmir" },
  { slug: "bursa", name: "Bursa" },
  { slug: "antalya", name: "Antalya" },
  { slug: "adana", name: "Adana" },
  { slug: "gaziantep", name: "Gaziantep" },
  { slug: "konya", name: "Konya" },
  { slug: "kocaeli", name: "Kocaeli" },
  { slug: "kayseri", name: "Kayseri" },
  { slug: "mersin", name: "Mersin" },
  { slug: "eskisehir", name: "Eskişehir" },
  { slug: "samsun", name: "Samsun" },
  { slug: "trabzon", name: "Trabzon" },
  { slug: "diyarbakir", name: "Diyarbakır" },
  { slug: "sanliurfa", name: "Şanlıurfa" },
  { slug: "denizli", name: "Denizli" },
  { slug: "sakarya", name: "Sakarya" },
  { slug: "tekirdag", name: "Tekirdağ" },
  { slug: "balikesir", name: "Balıkesir" },
];

export default function SehirlerHubPage() {
  return (
    <main className="min-h-screen bg-[#fbfcfe] text-slate-900">
      <PublicHeader />
      <div className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        <header className="text-center">
          <h1 className="text-2xl font-black tracking-tight md:text-4xl">
            Şehrinize Özel Telefoncu Yönetim Programı
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
            20 şehirde GSM dükkanları VibeGSM kullanıyor. Şehrinizi seçin, yerel operasyonunuza uygun
            stok, servis ve tahsilat kurulumunu görün.{" "}
            <Link href="/neden-vibegsm" className="font-bold text-blue-600 hover:text-blue-700">
              Neden VibeGSM?
            </Link>{" "}
            ·{" "}
            <Link href="/takas-hesapla" className="font-bold text-blue-600 hover:text-blue-700">
              Takas hesapla
            </Link>
          </p>
        </header>
        <div className="mt-10 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {CITIES.map((c) => (
            <Link
              key={c.slug}
              href={`/sehirler/${c.slug}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 font-bold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:text-blue-700 hover:shadow-md"
            >
              {c.name} GSM Programı →
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
