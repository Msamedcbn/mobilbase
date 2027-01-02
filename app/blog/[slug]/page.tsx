import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BLOG_POSTS, getBlogPost } from "@/lib/blog-posts";
import { PublicHeader } from "@/components/public-header";
import { WhatsAppButtons } from "@/components/whatsapp-contacts";

const BASE_URL = process.env.APP_BASE_URL ?? "https://www.vibegsm.com.tr";

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const post = getBlogPost(params.slug);
  if (!post) return {};
  const seoTitle = post.metaTitle ?? post.title;
  return {
    title: seoTitle,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: seoTitle,
      description: post.description,
      type: "article",
      publishedTime: post.date,
      tags: post.tags,
    },
  };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("tr-TR", { year: "numeric", month: "long", day: "numeric" });
}

export default function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = getBlogPost(params.slug);
  if (!post) notFound();

  const otherPosts = BLOG_POSTS.filter((p) => p.slug !== post.slug)
    .sort((a, b) => {
      const aShared = a.tags.some((t) => post.tags.includes(t)) ? 1 : 0;
      const bShared = b.tags.some((t) => post.tags.includes(t)) ? 1 : 0;
      return bShared - aShared;
    })
    .slice(0, 3);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.description,
    image: `${BASE_URL}/blog/${post.slug}/opengraph-image`,
    keywords: [post.focusKeyword, ...post.tags].join(", "),
    datePublished: post.date,
    author: { "@type": "Organization", name: "VibeGSM" },
    publisher: { "@type": "Organization", name: "VibeGSM" },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: BASE_URL },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${BASE_URL}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: `${BASE_URL}/blog/${post.slug}` },
    ],
  };

  return (
    <main className="relative min-h-[100dvh] bg-[#fbfcfe] text-slate-900">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />

      <PublicHeader />

      <article className="mx-auto max-w-3xl px-5 py-16 md:px-8">
        <Link href="/blog" className="text-xs font-bold text-blue-600 hover:text-blue-700 transition">
          ← Tüm yazılar
        </Link>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>{formatDate(post.date)}</span>
          <span>·</span>
          <span>{post.readingMinutes} dk okuma</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <span key={tag} className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">
              {tag}
            </span>
          ))}
        </div>

        <h1 className="mt-4 text-[clamp(1.75rem,3.5vw,2.75rem)] font-black leading-[1.15] tracking-[-0.02em] text-slate-900">
          {post.title}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">{post.excerpt}</p>

        <div className="mt-10 flex flex-col gap-8">
          {post.sections.map((section, idx) => (
            <div key={idx}>
              {section.heading && (
                <h2 className="text-lg font-black text-slate-900 md:text-xl">{section.heading}</h2>
              )}
              {section.paragraphs?.map((p, pIdx) => (
                <p key={pIdx} className={`text-[15px] leading-[1.8] text-slate-600 ${section.heading ? "mt-3" : ""} ${pIdx > 0 ? "mt-3" : ""}`}>
                  {p}
                </p>
              ))}
              {section.list && (
                <ul className="mt-3 flex flex-col gap-2">
                  {section.list.map((item, lIdx) => (
                    <li key={lIdx} className="flex gap-2 text-[15px] leading-relaxed text-slate-600">
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-blue-500" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div className="mt-14 rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-900 via-slate-900 to-slate-950 p-6 text-white text-center shadow-xl md:p-10">
          <span className="rounded-full bg-blue-500/20 px-3.5 py-1 text-xs font-black text-blue-300 border border-blue-400/30">
            VibeGSM Hibrit Yönetim Platformu
          </span>
          <h3 className="mt-3 text-xl font-black md:text-3xl">Teknik Servisinizi ve Mağazanızı Tek Panelden Yönetmeye Başlayın</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300 leading-relaxed">
            Stok, IMEI takibi, 15 noktalı servis kabul formu, canlı WhatsApp bildirimleri, 2. el buyback ve veresiyeleri tek sistemde birleştirin.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <WhatsAppButtons message={`Merhaba, "${post.title}" blog yazınızı okudum. VibeGSM hakkında bilgi almak istiyorum.`} />
            <Link
              href="/kayit"
              className="rounded-full bg-blue-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500"
            >
              7 Gün Ücretsiz Deneyin
            </Link>
          </div>
        </div>

        {post.tags.includes("İkinci El") && (
          <Link
            href="/telefon-alim-sozlesmesi"
            className="mt-6 block rounded-2xl border border-blue-200 bg-blue-50 p-5 text-sm font-bold text-blue-800 hover:bg-blue-100"
          >
            Ücretsiz ikinci el telefon alım sözleşmesi: doldurun ve yazdırın →
          </Link>
        )}

        {otherPosts.length > 0 && (
          <div className="mt-14">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Hızlı işlemler</p>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <Link
                href="/takas-hesapla"
                className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm font-bold text-blue-800 hover:bg-blue-100"
              >
                Takas fiyatı hesapla →
              </Link>
              <Link
                href="/karsilastir/excel"
                className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-bold text-slate-800 hover:border-blue-200 hover:text-blue-700"
              >
                Excel ile karşılaştır →
              </Link>
              <Link
                href="/neden-vibegsm"
                className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-bold text-slate-800 hover:border-blue-200 hover:text-blue-700"
              >
                Neden VibeGSM? →
              </Link>
            </div>
            <p className="mt-10 text-xs font-bold uppercase tracking-wider text-slate-500">Diğer yazılar</p>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {otherPosts.map((p) => (
                <Link
                  key={p.slug}
                  href={`/blog/${p.slug}`}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                >
                  <h4 className="text-sm font-bold leading-snug text-slate-900">{p.title}</h4>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">{p.excerpt}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </article>
    </main>
  );
}
