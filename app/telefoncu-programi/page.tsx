import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { WhatsAppButtons } from "@/components/whatsapp-contacts";
import { ANNUAL_DISCOUNT_PCT, PLAN_PRICE_TRY } from "@/lib/subscription-plans";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";
const PAGE_URL = `${BASE_URL}/telefoncu-programi`;
const tl = (value: number) => value.toLocaleString("tr-TR");
const MONTHLY = tl(PLAN_PRICE_TRY.monthly);
const ANNUAL = tl(PLAN_PRICE_TRY.annual);

export const metadata: Metadata = {
  title: "Telefoncu Programı: Özellikler ve 2027 Fiyatı",
  description: `Telefoncu programı nedir, ne kadar? IMEI stok, barkodlu satış, tamir takibi, veresiye ve ikinci el alım tek pakette: aylık ${MONTHLY} TL, 7 gün ücretsiz.`,
  alternates: { canonical: "/telefoncu-programi" },
  openGraph: {
    title: "Telefoncu Programı: Özellikler ve Fiyat",
    description: `Satış, servis, stok ve veresiye tek ekranda. Aylık ${MONTHLY} TL, tüm özellikler dahil.`,
    url: PAGE_URL,
  },
};

const GROUPS = [
  {
    title: "Satış ve stok",
    items: [
      "Barkod veya IMEI okutarak satış",
      "Nakit, kart ve havaleyi aynı satışta bölme",
      "Telefonu IMEI ile, aksesuarı adetle takip",
      "Azalan ürün uyarısı ve şubeler arası transfer",
    ],
  },
  {
    title: "Teknik servis",
    items: [
      "15 noktalı kabul formu ve barkodlu fiş",
      "Müşteriye WhatsApp'tan takip linki",
      "Takılan parçanın stoktan düşmesi",
      "Teknisyen primi ve garanti geçmişi",
    ],
  },
  {
    title: "Veresiye ve taksit",
    items: [
      "Müşteri başına güncel borç ve kredi limiti",
      "Vadesi gelen ve geçen borç listesi",
      "Taksit planı ve tahsilat kaydı",
      "Tek tıkla hazır WhatsApp hatırlatması",
    ],
  },
  {
    title: "İkinci el ve yönetim",
    items: [
      "Cihaz durumuna göre alım teklifi",
      "Yazdırılabilir alım sözleşmesi",
      "Kasiyer, teknisyen ve muhasebeci yetkileri",
      "Kasa, gider ve kâr raporu",
    ],
  },
];

const COMPARISON = [
  ["IMEI ile tek tek cihaz takibi", "Elle yazılır", "Çoğunda yok, adet tutar", "Var"],
  ["Tamir kabul formu ve takip linki", "Yok", "Yok", "Var"],
  ["Veresiye limiti ve vade listesi", "Hatırlamaya bağlı", "Cari hesap var", "Var, satış ekranına bağlı"],
  ["İkinci el alım sözleşmesi", "Elle doldurulur", "Yok", "Kayıttan yazdırılır"],
  ["Şubeyi uzaktan görme", "Yok", "Programa göre değişir", "Var"],
];

const FAQS = [
  {
    q: "Telefoncu programı nedir?",
    a: "Telefoncu programı; cep telefonu satan, tamir eden veya ikinci el alan dükkanların satışını, IMEI'li stoğunu, servis kayıtlarını ve veresiyesini tek yerden yürüttüğü yazılımdır. Genel ön muhasebe programından farkı, her cihazı IMEI numarasıyla ayrı izlemesi ve tamir sürecini de kapsamasıdır.",
  },
  {
    q: "Telefoncu programı ne kadar?",
    a: `VibeGSM'de tek paket vardır ve tüm özellikler dahildir: aylık ${MONTHLY} TL. Yıllık ödeme ${ANNUAL} TL'dir, yani aylığa göre %${ANNUAL_DISCOUNT_PCT} indirimlidir. Kurulum ücreti ve taahhüt yoktur.`,
  },
  {
    q: "Ücretsiz deneyebilir miyim?",
    a: "Evet, 7 gün ücretsiz deneyebilirsiniz. Kredi kartı istenmez, hesabınız kayıt olunca açılır.",
  },
  {
    q: "Bilgisayara kurmam gerekiyor mu?",
    a: "Hayır. VibeGSM tarayıcıda çalışır; bilgisayar, tablet ve telefondan aynı hesaba girilir. Barkod okuyucu ve fiş yazıcısı kullanabilirsiniz.",
  },
  {
    q: "Excel'deki stok ve müşteri listem ne olacak?",
    a: "Mevcut stok, müşteri ve borç listelerinizi ekibimizle birlikte aktarırsınız. Denemeyi açtıktan sonra WhatsApp'tan yazmanız yeterli.",
  },
  {
    q: "Yalnızca tamir yapıyorum, bana uygun mu?",
    a: "Evet. Servis kabulü, parça stoğu, takip linki ve veresiye tek başına kullanılabilir; satış ekranını kullanmak zorunda değilsiniz.",
  },
];

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: BASE_URL },
      { "@type": "ListItem", position: 2, name: "Telefoncu Programı", item: PAGE_URL },
    ],
  },
];

const primaryCta =
  "inline-flex items-center rounded-full bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 active:translate-y-px";

export default function TelefoncuProgramiPage() {
  return (
    <main className="min-h-screen bg-[#fbfcfe] text-slate-900">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PublicHeader />

      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:px-8 md:pt-14">
        <section className="grid items-center gap-10 md:grid-cols-[0.95fr_1.05fr]">
          <div>
            <h1 className="text-[clamp(2rem,4vw,3.1rem)] font-black leading-[1.08] tracking-[-0.03em]">
              Telefoncu programı: dükkanın tamamı tek ekranda
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              Satış, IMEI&apos;li stok, tamir, ikinci el alım ve veresiye birbirine bağlı çalışır. Aylık {MONTHLY} TL, tüm
              özellikler dahil.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/kayit" className={primaryCta}>
                7 Gün Ücretsiz Deneyin
              </Link>
              <a
                href="#fiyat"
                className="inline-flex items-center rounded-full border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50"
              >
                Fiyatı Gör
              </a>
            </div>
          </div>
          <Image
            src="/ekran/satis-ekrani.jpg"
            alt="VibeGSM satış ekranı: ürün listesi, sepet ve ödeme (deneme verisi)"
            width={1280}
            height={800}
            priority
            sizes="(min-width: 768px) 560px, 100vw"
            className="h-auto w-full rounded-2xl border border-slate-200 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.35)]"
          />
        </section>

        <section className="mt-20 max-w-3xl">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">{FAQS[0].q}</h2>
          <p className="mt-4 text-base leading-relaxed text-slate-700">{FAQS[0].a}</p>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Programda neler var?</h2>
          <div className="mt-8 grid gap-x-12 gap-y-10 md:grid-cols-2">
            {GROUPS.map((group) => (
              <div key={group.title} className="border-t-2 border-blue-600 pt-4">
                <h3 className="text-lg font-black">{group.title}</h3>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700 marker:text-slate-400">
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="fiyat" className="mt-20 scroll-mt-24 rounded-2xl bg-blue-50 p-6 md:p-10">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Telefoncu programı fiyatı</h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-700">
            Tek paket var, tüm özellikler içinde. Modül ücreti, kurulum ücreti ve taahhüt yok.
          </p>
          <dl className="mt-8 grid gap-8 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-bold text-slate-600">Aylık ödeme</dt>
              <dd className="mt-1 text-4xl font-black tracking-tight">{MONTHLY} TL</dd>
              <dd className="mt-2 text-sm text-slate-600">Ay ay devam edersiniz.</dd>
            </div>
            <div>
              <dt className="text-sm font-bold text-slate-600">Yıllık ödeme</dt>
              <dd className="mt-1 text-4xl font-black tracking-tight">{ANNUAL} TL</dd>
              <dd className="mt-2 text-sm text-slate-600">
                Aya yaklaşık {tl(Math.round(PLAN_PRICE_TRY.annual / 12))} TL düşer, %{ANNUAL_DISCOUNT_PCT} indirimlidir.
              </dd>
            </div>
          </dl>
          <Link href="/kayit" className={`mt-8 ${primaryCta}`}>
            7 Gün Ücretsiz Deneyin
          </Link>
        </section>

        <section className="mt-20">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Defter, ön muhasebe ve telefoncu programı farkı</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="p-4 font-bold">İhtiyaç</th>
                  <th scope="col" className="p-4 font-bold">Defter veya Excel</th>
                  <th scope="col" className="p-4 font-bold">Genel ön muhasebe</th>
                  <th scope="col" className="p-4 font-bold text-blue-700">VibeGSM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARISON.map(([need, ...cells]) => (
                  <tr key={need}>
                    <th scope="row" className="p-4 font-bold">{need}</th>
                    {cells.map((cell, index) => (
                      <td key={index} className={`p-4 ${index === 2 ? "font-bold text-slate-900" : "text-slate-600"}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-20 max-w-3xl">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Sık sorulan sorular</h2>
          <div className="mt-6 space-y-7">
            {FAQS.slice(1).map((f) => (
              <div key={f.q}>
                <h3 className="text-base font-black">{f.q}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-slate-700">{f.a}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap gap-3">
            <WhatsAppButtons message="Merhaba, telefoncu programı için bilgi almak istiyorum." />
          </div>
        </section>

        <nav aria-label="İlgili sayfalar" className="mt-16 flex flex-wrap gap-x-8 gap-y-3 border-t border-slate-200 pt-6 text-sm font-bold text-blue-700">
          <Link href="/teknik-servis-programi" className="hover:underline">Teknik servis programı</Link>
          <Link href="/veresiye-takip-programi" className="hover:underline">Veresiye takip programı</Link>
          <Link href="/telefon-alim-sozlesmesi" className="hover:underline">Ücretsiz telefon alım sözleşmesi</Link>
          <Link href="/karsilastir/excel" className="hover:underline">Excel ile maliyet karşılaştırması</Link>
        </nav>
      </div>
    </main>
  );
}
