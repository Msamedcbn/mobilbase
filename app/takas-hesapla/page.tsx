import type { Metadata } from "next";
import { readLocalStore } from "@/lib/local-store";
import { BuybackCalculator } from "./calculator";
import { PublicHeader } from "@/components/public-header";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export const metadata: Metadata = {
  title: "Telefon Takas Hesaplama (2026) | 2. El Buyback Fiyatı Öğrenin",
  description:
    "Telefon takas değerini anında hesaplayın: marka, model ve duruma göre güncel 2. el buyback fiyatı. Bayiler için IMEI'li alım sözleşmesi ve stok entegrasyonu ile.",
  alternates: { canonical: "/takas-hesapla" },
  openGraph: {
    title: "Telefon Takas Hesaplama | VibeGSM Buyback",
    description:
      "Cihazınızın takas değerini saniyeler içinde öğrenin. Bayiler için otomatik sözleşme, servis yönlendirme ve stok kaydı.",
    url: `${BASE_URL}/takas-hesapla`,
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function TakasHesaplaPage() {
  const store = await readLocalStore();
  const rules = (store.pricingRules || []).filter((r: any) => r.isActive !== false);

  const brands = [...new Set(rules.map((r: any) => r.brand))].sort() as string[];
  const models = rules.map((r: any) => ({
    brand: r.brand as string,
    model: r.modelPattern as string,
    basePrice: r.basePrice as number,
  }));

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "Telefon takas değeri nasıl hesaplanır?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Marka, model ve kozmetik/fonksiyonel duruma göre baz fiyat üzerinden katsayı uygulanır. Bayiler VibeGSM'de bu fiyatı otomatik teklif + sözleşmeye dönüştürür.",
        },
      },
      {
        "@type": "Question",
        name: "2. el alımda hangi belgeler gerekli?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Satıcının kimlik bilgisi, IMEI beyanı ve imzalı alım sözleşmesi. VibeGSM bu evrakı tek tıkla termal/A4 çıktı olarak üretir.",
        },
      },
      {
        "@type": "Question",
        name: "Takasla alınan cihaz stoğa nasıl işlenir?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Cihaz IMEI ile stoğa girer, servise yönlendirilebilir veya doğrudan satışa çıkar. Aynı IMEI'nin mükerrer kaydı sistemsel engellenir.",
        },
      },
    ],
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#030712] to-[#06101e]">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <PublicHeader />
      <BuybackCalculator brands={brands} models={models} />
      <section className="mx-auto max-w-4xl px-5 pb-16 text-slate-300 md:px-8">
        <h1 className="text-2xl font-black text-white md:text-3xl">Telefon Takas Hesaplama ve 2. El Buyback Rehberi</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Yukarıdaki araçla cihazınızın ön takas değerini öğrenin. Bayiler için süreç burada bitmez:{" "}
          <a href="/blog/ikinci-el-telefon-alim-satim-buyback-sureci" className="font-bold text-blue-400 hover:text-blue-300">
            buyback süreç rehberi
          </a>
          ,{" "}
          <a href="/blog/imei-seri-no-takibi-neden-onemli" className="font-bold text-blue-400 hover:text-blue-300">
            IMEI takibi
          </a>{" "}
          ve{" "}
          <a href="/karsilastir/excel" className="font-bold text-blue-400 hover:text-blue-300">
            Excel karşılaştırması
          </a>{" "}
          ile takas operasyonunuzu tek panelde yönetin.{" "}
          <a href="/kayit" className="font-bold text-white underline">7 gün ücretsiz deneyin →</a>
        </p>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <a href="/neden-vibegsm" className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm font-bold text-white hover:bg-white/10">Neden VibeGSM? →</a>
          <a href="/blog/ikinci-el-telefon-alim-sozlesmesi-ornegi-ve-buyback-muvafakatname" className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm font-bold text-white hover:bg-white/10">Alım sözleşmesi örneği →</a>
          <a href="/sehirler/istanbul" className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm font-bold text-white hover:bg-white/10">İstanbul bayi çözümü →</a>
        </div>
      </section>
    </div>
  );
}
