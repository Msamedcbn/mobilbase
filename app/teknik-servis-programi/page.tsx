import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export const metadata: Metadata = {
  title: "Teknik Servis Programı (2026) | Telefon Tamir Takip Yazılımı",
  description:
    "Telefon teknik servisleri için cihaz kabul formu, 15 noktalı muayene, WhatsApp takip linki, parça düşümü ve teknisyen primi tek panelde. 7 gün ücretsiz deneyin.",
  alternates: { canonical: "/teknik-servis-programi" },
  openGraph: {
    title: "Teknik Servis Programı | VibeGSM",
    description: "Kağıt fişi bırakın: barkodlu kabul, canlı takip, otomatik bildirim.",
    url: `${BASE_URL}/teknik-servis-programi`,
  },
};

const FAQS = [
  {
    q: "Kağıt fişten geçiş ne kadar sürer?",
    a: "Aynı gün. Kabul formu şablonunuzu ekibimizle birlikte 30 dakikada kurarsınız, eski kayıtlar kaybolmaz.",
  },
  {
    q: "Müşteri cihazını nasıl takip eder?",
    a: "Kabul anında müşteriye canlı WhatsApp takip linki gider. Parça bekliyor, hazır, teslim edildi adımları otomatik bildirilir.",
  },
  {
    q: "Teknisyen primi hesaplanıyor mu?",
    a: "Evet. Tamir kârı üzerinden teknisyen hakedişi otomatik hesaplanır, ay sonu tartışması bitirir.",
  },
];

export default function TeknikServisProgramiPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "VibeGSM Teknik Servis Programı",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${BASE_URL}/teknik-servis-programi`,
    offers: { "@type": "Offer", priceCurrency: "TRY", availability: "https://schema.org/InStock", url: BASE_URL },
  };

  return (
    <main className="min-h-screen bg-[#fbfcfe] text-slate-900">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <PublicHeader />
      <div className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        <header className="text-center">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
            Teknik Servis Programı
          </span>
          <h1 className="mt-4 text-2xl font-black tracking-tight md:text-4xl">
            Telefon Tamir Takip Programı: Kabulden Teslime Tek Panel
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
            Kağıt fiş kaybolur, müşteri arar, teknisyen bölünür. VibeGSM ile{" "}
            <strong>15 noktalı kabul formu</strong>, <strong>barkodlu fiş</strong> ve{" "}
            <strong>canlı WhatsApp takip</strong> aynı akışta çalışır. Detaylı süreç için{" "}
            <Link href="/blog/teknik-servis-yonetim-yazilimi" className="font-bold text-blue-600 hover:text-blue-700">
              dijitalleşme rehberini
            </Link>{" "}
            okuyun.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/kayit"
              className="rounded-full bg-blue-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500"
            >
              7 Gün Ücretsiz Deneyin
            </Link>
            <a
              href="https://wa.me/905454403452?text=Merhaba%2C%20teknik%20servis%20program%C4%B1%20i%C3%A7in%20bilgi%20almak%20istiyorum."
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[#25D366] px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-[#25D366]/25 hover:brightness-105"
            >
              WhatsApp ile Sorun
            </a>
          </div>
          <p className="mt-4 text-xs font-semibold text-slate-500">
            Aylık 500₺ · Taahhüt yok · Kredi kartı gerekmez ·{" "}
            <Link href="/#pricing" className="font-bold text-blue-600 underline hover:text-blue-700">
              Fiyat detayını görün →
            </Link>
          </p>
        </header>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {[
            { t: "15 noktalı fiziki muayene", d: "Cam, FaceID, batarya, kasa çizikleri kayıt altında. Müşteri tartışması baştan biter." },
            { t: "Otomatik WhatsApp bildirim", d: "Durum değişince müşteri linkten izler. Dükkan telefon trafiği %70 azalır." },
            { t: "Yedek parça otomatik düşüm", d: "Takılan ekran/batarya stoktan düşer, tamir kârı net görünür." },
            { t: "Garanti ve geçmiş sorgulama", d: "Aynı cihaz tekrar gelince önceki işlem ve garanti durumu tek aramada çıkar." },
          ].map((c) => (
            <div key={c.t} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-black">{c.t}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{c.d}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 rounded-3xl border border-slate-200 bg-white p-6 md:p-8">
          <h2 className="text-lg font-black">Sık sorulan sorular</h2>
          <div className="mt-4 flex flex-col gap-4">
            {FAQS.map((f) => (
              <div key={f.q}>
                <p className="text-sm font-bold">{f.q}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-3 text-sm md:grid-cols-3">
          <Link href="/blog/teknik-servis-yonetim-yazilimi" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold hover:border-blue-200 hover:text-blue-700">
            Servis rehberi →
          </Link>
          <Link href="/blog/telefon-tamiri-garanti-takip-sistemi" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold hover:border-blue-200 hover:text-blue-700">
            Garanti takibi →
          </Link>
          <Link href="/karsilastir/excel" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold hover:border-blue-200 hover:text-blue-700">
            Excel ile karşılaştır →
          </Link>
        </div>
      </div>
    </main>
  );
}
