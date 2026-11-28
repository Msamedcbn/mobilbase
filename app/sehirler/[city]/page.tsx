import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicHeader } from "@/components/public-header";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

const CITIES: Record<string, { name: string; region: string; description: string }> = {
  istanbul: {
    name: "İstanbul",
    region: "Marmara",
    description: "İstanbul'daki cep telefonu bayileri, teknik servis merkezleri ve 2. el alım satım mağazaları için özel bulut yönetim yazılımı.",
  },
  ankara: {
    name: "Ankara",
    region: "İç Anadolu",
    description: "Ankara genelindeki GSM dükkanları, tamirhaneler ve telefon satıcıları için IMEI stok, veresiye ve POS otomasyonu.",
  },
  izmir: {
    name: "İzmir",
    region: "Ege",
    description: "İzmir ve çevre ilçelerdeki telefon bayileri için teknik servis kabul formu, barkodlu POS ve 2. el buyback yazılımı.",
  },
  bursa: {
    name: "Bursa",
    region: "Marmara",
    description: "Bursa GSM dükkanları ve telefon tamir merkezleri için bulut tabanlı stok, kargo ve veresiye takip sistemi.",
  },
  antalya: {
    name: "Antalya",
    region: "Akdeniz",
    description: "Antalya telefoncuları ve teknik servisleri için müşteri onaylı WhatsApp takip ve barkodlu hızlı satış programı.",
  },
  adana: {
    name: "Adana",
    region: "Akdeniz",
    description: "Adana cep telefonu bayileri için IMEI takibi, veresiye borç kontrolü ve 2. el cihaz alım sözleşmesi jeneratörü.",
  },
  gaziantep: {
    name: "Gaziantep",
    region: "Güneydoğu Anadolu",
    description: "Gaziantep telefon dükkanları için GSMP backoffice mantığıyla geliştirilmiş tam teşekküllü mağaza ve tamir otomasyonu.",
  },
  konya: {
    name: "Konya",
    region: "İç Anadolu",
    description: "Konya GSM bayileri için hızlı POS satışı, stok takibi, 15 noktalı servis kabul formu ve cari hesap programı.",
  },
  kocaeli: {
    name: "Kocaeli",
    region: "Marmara",
    description: "Kocaeli ve İzmit telefon satıcıları ile teknik servisler için kesintisiz bulut mağaza otomasyon yazılımı.",
  },
  kayseri: {
    name: "Kayseri",
    region: "İç Anadolu",
    description: "Kayseri GSM dükkanları için IMEI envanteri, aksesuar satışı, yedek parça düşümü ve veresiye borç takibi.",
  },
  mersin: {
    name: "Mersin",
    region: "Akdeniz",
    description: "Mersin telefon bayileri için POS, IMEI stok ve teknik servis takibini tek panelde birleştiren bulut yazılım.",
  },
  eskisehir: {
    name: "Eskişehir",
    region: "İç Anadolu",
    description: "Eskişehir GSM dükkanları için barkodlu satış, servis kabul formu ve cari hesap otomasyonu.",
  },
  samsun: {
    name: "Samsun",
    region: "Karadeniz",
    description: "Samsun telefoncuları için stok, veresiye ve 2. el alım süreçlerini dijitalleştiren yönetim programı.",
  },
  trabzon: {
    name: "Trabzon",
    region: "Karadeniz",
    description: "Trabzon teknik servisleri ve bayileri için cihaz kabul, parça düşümü ve WhatsApp takip linki otomasyonu.",
  },
  diyarbakir: {
    name: "Diyarbakır",
    region: "Güneydoğu Anadolu",
    description: "Diyarbakır GSM bayileri için IMEI takibi, taksit yönetimi ve çoklu şube kontrolü sunan bulut panel.",
  },
  sanliurfa: {
    name: "Şanlıurfa",
    region: "Güneydoğu Anadolu",
    description: "Şanlıurfa telefon dükkanları için hızlı POS, stok uyarısı ve veresiye hatırlatma sistemi.",
  },
  denizli: {
    name: "Denizli",
    region: "Ege",
    description: "Denizli telefon bayileri için servis, stok ve tahsilatı tek ekranda toplayan yönetim yazılımı.",
  },
  sakarya: {
    name: "Sakarya",
    region: "Marmara",
    description: "Sakarya GSM dükkanları için 2. el sözleşme, IMEI envanter ve teknik servis kabul otomasyonu.",
  },
  tekirdag: {
    name: "Tekirdağ",
    region: "Marmara",
    description: "Tekirdağ telefoncuları için bulut stok, POS ve cari takip ile dükkanı her yerden yönetme imkânı.",
  },
  balikesir: {
    name: "Balıkesir",
    region: "Marmara",
    description: "Balıkesir GSM bayileri için tamir takip, yedek parça stoğu ve taksit tahsilat yönetimi.",
  },
};

const LOCAL_INFO: Record<string, string> = {
  konya:
    "Konya merkez (Selçuklu, Meram, Karatay) ile Akşehir, Ereğli ve Çumra ilçelerindeki GSM dükkanları ve teknik servisler için IMEI envanter, hızlı POS satışı ve 2. el cihaz alım sözleşmesi rehberi. Konya'da telefoncu dükkanı açanlar için veresiye borç takibi ve kredi limiti kontrolü kritik öneme sahiptir.",
  kayseri:
    "Kayseri Merkez, Kocasinan ve Melikgazi ile Sultanhanı, İncesu ve Tomarza'daki GSM dükkanları için IMEI envanteri, aksesuar satışı, yedek parça düşümü ve veresiye borç takibi. Kayseri telefoncularının kasa mutabakatını tek panelden yönetin.",
  izmir:
    "İzmir Konak, Karşıyaka, Çiğli, Bornova, Buca ve Alsancak'daki telefon bayileri ve teknik servisleri için teknik servis kabul formu, barkodlu POS ve 2. el buyback yazılımı. İzmir'de cep telefonu servisi işletmenizi dijitalleştirin.",
  gaziantep:
    "Gaziantep Şehitkamil, Şahinbey, Nizip ve Oğuzeli'deki telefon dükkanları için GSMP backoffice mantığıyla tam teşekküllü mağaza ve tamir otomasyonu. Gaziantep telefoncu programıyla stoğunuzu tek panelden takip edin.",
  ankara:
    "Ankara Çankaya, Keçiören, Mamak, Yenimahalle, Etimesgut ve Gölbaşı'deki GSM dükkanları, tamirhaneler ve telefon satıcıları için IMEI stok, veresiye ve POS otomasyonu. Ankara'da telefoncu dükkanı açanlar için hızlı başlangıç rehberi.",
  bursa:
    "Bursa Osmangazi, Yıldırım, Nilüfer, Gemlik, Mudanya ve İnegöl'deki GSM dükkanları ve telefon tamir merkezleri için bulut tabanlı stok, kargo ve veresiye takip sistemi. Bursa'da telefon bayii işletmenizi büyütün.",
  adana:
    "Adana Seyhan, Yüreğir, Çukurova, Sarıçam ve Kozan'daki cep telefonu bayileri için IMEI takibi, veresiye borç kontrolü ve 2. el cihaz alım sözleşmesi jeneratörü. Adana telefoncular için yerel destek.",
  default:
    "Çevredeki ilçelerdeki GSM dükkanları ve teknik servisler için bulut tabanlı stok, POS, veresiye ve 2. el buyback otomasyonu.",
};

type Props = {
  params: { city: string };
};

export function generateStaticParams() {
  return Object.keys(CITIES).map((city) => ({ city }));
}

export function generateMetadata({ params }: Props): Metadata {
  const cityInfo = CITIES[params.city.toLowerCase()];
  if (!cityInfo) return { title: "Şehir Bulunamadı" };

  return {
    title: `${cityInfo.name} Telefoncu Yönetim Programı & Teknik Servis Yazılımı`,
    description: `${cityInfo.name} şehrindeki GSM dükkanları ve telefon tamircileri için bulut tabanlı stok, POS, veresiye ve 2. el alım sözleşmesi otomasyonu.`,
    alternates: { canonical: `/sehirler/${params.city}` },
    openGraph: {
      title: `${cityInfo.name} Telefoncu Yönetim Programı | VibeGSM`,
      description: cityInfo.description,
      url: `${BASE_URL}/sehirler/${params.city}`,
    },
  };
}

export default function CitySeoPage({ params }: Props) {
  const cityKey = params.city.toLowerCase();
  const cityInfo = CITIES[cityKey];

  if (!cityInfo) {
    notFound();
  }

  const serviceJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${cityInfo.name} Telefoncu ve Teknik Servis Yönetim Yazılımı`,
    provider: {
      "@type": "Organization",
      name: "VibeGSM",
      url: BASE_URL,
    },
    areaServed: {
      "@type": "AdministrativeArea",
      name: cityInfo.name,
    },
    description: cityInfo.description,
  };

  const localBusinessJsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: `VibeGSM ${cityInfo.name} Telefoncu ve Teknik Servis`,
    description: cityInfo.description,
    url: `${BASE_URL}/sehirler/${cityKey}`,
    telephone: "+905454403452",
    address: {
      "@type": "PostalAddress",
      addressLocality: cityInfo.name,
      addressCountry: "TR",
    },
    serviceArea: {
      "@type": "City",
      name: cityInfo.name,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: BASE_URL },
      { "@type": "ListItem", position: 2, name: "Şehirler", item: `${BASE_URL}/sehirler/istanbul` },
      { "@type": "ListItem", position: 3, name: cityInfo.name, item: `${BASE_URL}/sehirler/${cityKey}` },
    ],
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `${cityInfo.name} telefoncu programı Excel'den ne fark sağlar?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: "Excel'de IMEI tekilleştirme, şube bazlı stok ve otomatik veresiye hatırlatma yoktur. VibeGSM tümünü tek panelde otomatik yapar.",
        },
      },
      {
        "@type": "Question",
        name: `${cityInfo.name} teknik servis için kabul formu basabilir miyim?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: "Evet. 15 noktalı fiziki muayene formu barkodlu fiş olarak basılır ve müşteriye canlı WhatsApp takip linki gönderilir.",
        },
      },
      {
        "@type": "Question",
        name: "Geçiş sürecinde verilerim kaybolur mu?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Hayır. Mevcut Excel ve defter kayıtlarınız ekibimizle birlikte aktarılır, 7 gün ücretsiz deneme ile risksiz başlarsınız.",
        },
      },
    ],
  };

  return (
    <main className="min-h-screen bg-[#fbfcfe] text-slate-900">
      {/* eslint-disable-next-line react/no-danger */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            serviceJsonLd,
            localBusinessJsonLd,
            breadcrumbJsonLd,
            faqJsonLd,
          ]),
        }}
      />

      <PublicHeader />

      <div className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        <div className="mb-6 flex items-center justify-end">
          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-black text-blue-800">
            {cityInfo.name} Yerel GSM Çözümü
          </span>
        </div>

        <header className="text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-4xl">
            {cityInfo.name} Telefoncu Yönetim Programı &amp; Teknik Servis Otomasyonu
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
            {cityInfo.description} Masaüstüne bağımlı kalmadan, <strong>{cityInfo.name}&apos;deki dükkanınızı internet olan her yerden yönetin</strong>.
          </p>
        </header>

        {/* Feature Cards Grid */}
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 font-bold mb-3">
              📱
            </div>
            <h3 className="text-base font-black text-slate-900">IMEI Bazlı Mağaza Envanteri</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {cityInfo.name}&apos;deki dükkanınızda satılan veya takasa alınan tüm sıfır ve 2. el cihazları IMEI numaralarıyla tekilleştirin. Stok kaçağını sıfırlayın.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 font-bold mb-3">
              🛠️
            </div>
            <h3 className="text-base font-black text-slate-900">15 Noktalı Teknik Servis Kabulü</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Tamire gelen telefonlarda müşteri tartışmalarını önleyin. Kabul fişini bastırın ve canlı WhatsApp takip linkini otomatik gönderin.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 font-bold mb-3">
              📄
            </div>
            <h3 className="text-base font-black text-slate-900">2. El Buyback Sözleşmesi</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {cityInfo.name}&apos;de vatandaştan 2. el cihaz alırken satıcının T.C. kimlik ve IMEI beyanını yasal alım sözleşmesiyle belgeleyin.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 font-bold mb-3">
              💼
            </div>
            <h3 className="text-base font-black text-slate-900">Cari Veresiye &amp; WhatsApp Hatırlatma</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Deftere yazılan borçları unutmaya son. Müşteri bazında kredi limiti koyun ve tek tıkla saygılı WhatsApp borç hatırlatması atın.
            </p>
          </div>
        </div>

        {/* Yerel içerik */}
        <div className="mt-12 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            {cityInfo.name} Yerel İhtiyaçlar
          </p>
          <p className="text-sm leading-relaxed text-slate-600">
            {LOCAL_INFO[cityKey] ?? LOCAL_INFO.default}
          </p>
          <p className="mt-4 text-sm font-bold text-slate-900">
            {cityInfo.name}&apos;deki dükkanınız için 7 gün ücretsiz deneme almak isterseniz{" "}
            <Link href="/kayit" className="text-blue-600 underline underline-offset-4">
              hesap oluşturun
            </Link>{" "}
            veya <a
              href={`https://wa.me/905454403452?text=${encodeURIComponent(`Merhaba, ${cityInfo.name} dükkanım için VibeGSM hakkında bilgi almak istiyorum.`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline underline-offset-4"
            >
              WhatsApp ile ulaşın
            </a>
            .
          </p>
        </div>

        {/* CTA Conversion Box */}
        <div className="mt-12 rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-900 via-slate-900 to-slate-950 p-6 text-white text-center shadow-xl md:p-10">
          <h3 className="text-xl font-black md:text-3xl">
            {cityInfo.name}&apos;deki Dükkanınızı VibeGSM ile Dijitalleştirin
          </h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300 leading-relaxed">
            10 saniyede hesabınızı oluşturun, 7 gün boyunca hiçbir ücret ödemeden tüm özellikleri sınırsız test edin.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href={`https://wa.me/905525751101?text=${encodeURIComponent(`Merhaba, ${cityInfo.name} dükkanım için VibeGSM hakkında bilgi almak istiyorum.`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-full bg-[#25D366] px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-[#25D366]/25 transition hover:brightness-105"
            >
              WhatsApp ile İletişime Geçin
            </a>
            <Link
              href="/kayit"
              className="rounded-full bg-blue-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500"
            >
              7 Gün Ücretsiz Deneyin
            </Link>
          </div>
        </div>

        {/* Other Cities Links */}
        <div className="mt-12 border-t border-slate-200 pt-8">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">İlgili rehberler</p>
          <div className="grid gap-3 text-sm md:grid-cols-3">
            <Link href="/blog/teknik-servis-yonetim-yazilimi" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold text-slate-800 hover:border-blue-200 hover:text-blue-700">
              Teknik servis yönetim rehberi →
            </Link>
            <Link href="/blog/telefon-bayii-stok-takip-sistemi" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold text-slate-800 hover:border-blue-200 hover:text-blue-700">
              Stok takip sistemi kurulumu →
            </Link>
            <Link href="/karsilastir/excel" className="rounded-2xl border border-slate-200 bg-white p-4 font-bold text-slate-800 hover:border-blue-200 hover:text-blue-700">
              Excel vs VibeGSM karşılaştırma →
            </Link>
          </div>
          <p className="mt-8 text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Diğer Şehirler</p>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(CITIES).map(([slug, c]) => (
              <Link
                key={slug}
                href={`/sehirler/${slug}`}
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  slug === cityKey
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {c.name} GSM Programı
              </Link>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
