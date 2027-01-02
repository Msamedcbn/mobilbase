import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { ContractForm } from "./contract-form";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";
const PAGE_URL = `${BASE_URL}/telefon-alim-sozlesmesi`;

export const metadata: Metadata = {
  title: "İkinci El Telefon Alım Sözleşmesi Örneği: Doldur, Yazdır",
  description:
    "Ücretsiz ikinci el telefon alım satım sözleşmesi örneği. Satıcı, cihaz ve IMEI bilgisini yazın, PDF kaydedin veya yazdırın. Üyelik gerekmez, bilgiler gönderilmez.",
  alternates: { canonical: "/telefon-alim-sozlesmesi" },
  openGraph: {
    title: "İkinci El Telefon Alım Sözleşmesi: Doldur, Yazdır",
    description: "Telefoncular için ücretsiz alım sözleşmesi. Üyelik gerekmez.",
    url: PAGE_URL,
  },
};

const FAQS = [
  {
    q: "İkinci el telefon alırken sözleşme neden gerekli?",
    a: "Cihazı kimden, ne zaman ve kaç liraya aldığınızı gösterir. Telefon sonradan çalıntı, kayıp veya borçlu çıkarsa satıcının imzalı beyanı ve kimlik bilgisi elinizde olur. Sözleşme tek başına sorumluluğu kaldırmaz; IMEI sorgusu ve kimlik kontrolüyle birlikte yapılmalıdır.",
  },
  {
    q: "Sözleşmede hangi bilgiler bulunmalı?",
    a: "Satıcının adı soyadı, T.C. kimlik numarası, adresi ve telefonu; cihazın markası, modeli ve IMEI numarası; ödenen tutar ve ödeme şekli; satıcının cihazın kendisine ait olduğuna dair beyanı; tarih ve iki tarafın imzası.",
  },
  {
    q: "IMEI numarası nereden öğrenilir ve sorgulanır?",
    a: "Telefonda *#06# tuşlandığında IMEI ekranda görünür. Kayıt durumunu e-Devlet'teki BTK IMEI sorgulama hizmetinden kontrol edin ve ekrandaki numarayı kutudaki ve cihazdaki numarayla karşılaştırın.",
  },
  {
    q: "Yazdığım bilgiler kaydediliyor mu?",
    a: "Hayır. Form tarayıcınızda çalışır; yazdıklarınız VibeGSM'e gönderilmez ve sayfayı kapatınca silinir. Çıktıyı siz saklarsınız.",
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
      { "@type": "ListItem", position: 2, name: "Telefon Alım Sözleşmesi", item: PAGE_URL },
    ],
  },
];

export default function TelefonAlimSozlesmesiPage() {
  return (
    <main className="min-h-screen bg-[#fbfcfe] text-slate-900 print:bg-white">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="print:hidden">
        <PublicHeader />
      </div>

      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:px-8 md:pt-14 print:max-w-none print:p-0">
        <header className="max-w-3xl print:hidden">
          <h1 className="text-[clamp(1.9rem,3.8vw,2.9rem)] font-black leading-[1.1] tracking-[-0.03em]">
            İkinci el telefon alım sözleşmesi
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Bilgileri yazın, sözleşme hazır olsun. Yazdırın veya PDF kaydedin. Ücretsizdir, üyelik istemez.
          </p>
        </header>

        <ContractForm />

        <section className="mt-16 rounded-2xl bg-blue-50 p-6 md:p-10 print:hidden">
          <h2 className="text-2xl font-black tracking-tight">Her alımda baştan doldurmayın</h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-700">
            VibeGSM&apos;de alım kaydını girdiğinizde sözleşme hazırlanır, cihaz IMEI&apos;siyle stoğa geçer. Eski alımları
            müşteri veya IMEI ile bulursunuz.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href="/kayit"
              className="inline-flex items-center rounded-full bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 active:translate-y-px"
            >
              7 Gün Ücretsiz Deneyin
            </Link>
            <Link href="/telefoncu-programi" className="text-sm font-bold text-blue-700 hover:underline">
              Özellikler ve fiyat
            </Link>
          </div>
        </section>

        <section className="mt-16 max-w-3xl print:hidden">
          <h2 className="text-2xl font-black tracking-tight">Sık sorulan sorular</h2>
          <div className="mt-6 space-y-7">
            {FAQS.map((f) => (
              <div key={f.q}>
                <h3 className="text-base font-black">{f.q}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-slate-700">{f.a}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-sm leading-relaxed text-slate-600">
            Bu metin genel bir örnektir, hukuki danışmanlık yerine geçmez. Düzenli alım yapıyorsanız bir avukata ve mali
            müşavirinize gösterin. Fatura ve gider pusulası için{" "}
            <Link href="/blog/ikinci-el-telefon-alim-satim-yasal-fatura-ve-gider-pusulasi-rehberi" className="font-bold text-blue-700 underline">
              belge rehberini
            </Link>{" "}
            okuyun.
          </p>
        </section>
      </div>
    </main>
  );
}
