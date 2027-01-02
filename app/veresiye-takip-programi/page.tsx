import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { PLAN_PRICE_TRY } from "@/lib/subscription-plans";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export const metadata: Metadata = {
  title: "Veresiye Takip Programı (2026) | Cari Hesap ve Tahsilat Yazılımı",
  description:
    "Telefon bayileri için müşteri bazlı cari bakiye, kredi limiti, vade uyarısı ve WhatsApp borç hatırlatma tek panelde. Defteri bırakın, tahsilatı hızlandırın.",
  alternates: { canonical: "/veresiye-takip-programi" },
  openGraph: {
    title: "Veresiye Takip Programı | VibeGSM",
    description: "Kredi limiti, vade takibi ve tek tıkla WhatsApp hatırlatma.",
    url: `${BASE_URL}/veresiye-takip-programi`,
  },
};

const FAQS = [
  {
    q: "Defterden geçişte bakiyeler kaybolur mu?",
    a: "Hayır. Mevcut müşteri ve borç listeleriniz ekibimizle birlikte aktarılır, her cari tek tek doğrulanır.",
  },
  {
    q: "Kredi limiti satış anında uyarır mı?",
    a: "Evet. Limiti dolmuş müşteriye POS ekranında anında uyarı çıkar, risk büyümeden görülür.",
  },
  {
    q: "WhatsApp hatırlatma nasıl çalışır?",
    a: "Vadesi yaklaşan veya geçen borçlar tek ekranda sıralanır, tek tıkla saygılı hatırlatma mesajı gönderilir.",
  },
];

export default function VeresiyeTakipProgramiPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <main className="min-h-screen bg-[#fbfcfe] text-slate-900">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <PublicHeader />
      <div className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        <header className="text-center">
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800">
            Veresiye Takip Programı
          </span>
          <h1 className="mt-4 text-2xl font-black tracking-tight md:text-4xl">
            Veresiye ve Cari Hesap Takibi: Nakit Akışınızı Koruyun
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
            &ldquo;Kim ne kadar borçlu&rdquo; sorusunun cevabı defterdeyse her zaman eskidir. VibeGSM ile{" "}
            <strong>anlık bakiye</strong>, <strong>kredi limiti</strong> ve <strong>vade uyarısı</strong> POS ile
            entegre çalışır. Yöntem detayı için{" "}
            <Link href="/blog/veresiye-cari-hesap-takibi-telefoncu" className="font-bold text-blue-600 hover:text-blue-700">
              risk yönetimi rehberini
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
            <Link
              href="/takas-hesapla"
              className="rounded-full border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              Takas Hesaplamayı Görün
            </Link>
          </div>
          <p className="mt-4 text-xs font-semibold text-slate-500">
            Aylık {PLAN_PRICE_TRY.monthly}₺ · Taahhüt yok · Kredi kartı gerekmez ·{" "}
            <Link href="/#pricing" className="font-bold text-blue-600 underline hover:text-blue-700">
              Fiyat detayını görün →
            </Link>
          </p>
        </header>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {[
            { t: "Müşteri bazlı anlık bakiye", d: "Dağınık sayfaları toplamak yok. Her müşterinin güncel borcu tek ekranda." },
            { t: "Kredi limiti + satış anı uyarısı", d: "Borçlu müşteriye yeni veresiye satış sistemsel frenlenir." },
            { t: "Vade sıralı tahsilat listesi", d: "Kimi önce aramanız gerektiği her sabah net görünür." },
            { t: "Taksit takvimi entegrasyonu", d: "Taksitli satışların geciken taksitleri aynı panelde izlenir." },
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
          <Link href="/blog/veresiye-cari-hesap-takibi-telefoncu" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold hover:border-blue-200 hover:text-blue-700">
            Veresiye rehberi →
          </Link>
          <Link href="/blog/taksitli-telefon-satisi-takip-yonetimi" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold hover:border-blue-200 hover:text-blue-700">
            Taksit yönetimi →
          </Link>
          <Link href="/telefoncu-programi" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold hover:border-blue-200 hover:text-blue-700">
            Telefoncu programı ve fiyatı →
          </Link>
        </div>
      </div>
    </main>
  );
}
