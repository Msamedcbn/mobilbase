"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";
import { api } from "@/components/studio/client";
import { StudioProvider, useStudio } from "@/components/studio/context";
import { ChatIcon, DotsIcon, HouseIcon, ReceiptIcon, StorefrontIcon } from "@/components/studio/icons";
import { ticketWaitDays } from "@/lib/studio-overview";

export const SECTIONS = [
  { href: "/studio", label: "Genel Bakış" },
  { href: "/studio/portfolio", label: "Firmalar" },
  { href: "/studio/helpdesk", label: "Destek" },
  { href: "/studio/billing", label: "Finans" },
  { href: "/studio/pricing", label: "Paketler" },
  { href: "/studio/marketing", label: "Kampanyalar", ownerOnly: true },
  { href: "/studio/logs", label: "Kayıtlar" },
  { href: "/studio/team", label: "Ekip", ownerOnly: true },
];

const PHONE_TABS = [
  { href: "/studio", label: "Bugün", icon: HouseIcon },
  { href: "/studio/portfolio", label: "Firmalar", icon: StorefrontIcon },
  { href: "/studio/helpdesk", label: "Destek", icon: ChatIcon },
  { href: "/studio/billing", label: "Finans", icon: ReceiptIcon },
  { href: "/studio/more", label: "Diğer", icon: DotsIcon },
];

const isCurrent = (pathname: string, href: string) => (href === "/studio" ? pathname === href : pathname.startsWith(href));

export function StudioShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="st">
      <StudioProvider>
        <Frame>{children}</Frame>
      </StudioProvider>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, isOwner, firms, today, ask, hasUnsaved } = useStudio();

  const waiting = useMemo(
    () => (firms.data ?? []).reduce((n, f) => n + f.meta.tickets.filter((t) => ticketWaitDays(t, today) !== null).length, 0),
    [firms.data, today],
  );
  const badge = (href: string) =>
    href === "/studio/helpdesk" && waiting > 0 ? <span className="st-count" aria-label={`${waiting} yanıt bekleyen talep`}>{waiting}</span> : null;

  /** Kaydedilmemiş değişiklik varken menüye ya da sekmeye basılırsa önce sorulur. */
  function guardLeave(event: React.MouseEvent) {
    const link = (event.target as HTMLElement).closest?.("a[href]");
    if (!link || !hasUnsaved() || event.ctrlKey || event.metaKey || event.shiftKey || link.getAttribute("target") === "_blank") return;
    event.preventDefault();
    event.stopPropagation();
    const href = link.getAttribute("href")!;
    ask({
      title: "Kaydedilmemiş değişiklik var",
      body: <p className="st-mut">Ayrılırsanız bu sayfada yazdıklarınız silinir.</p>,
      confirm: "Kaydetmeden ayrıl",
      danger: true,
      run: () => router.push(href),
    });
  }

  async function logout() {
    await api("/api/auth/logout", "POST").catch(() => null);
    window.location.href = "/studio/login";
  }

  const phoneCurrent = PHONE_TABS.slice(0, 4).find((t) => isCurrent(pathname, t.href))?.href ?? "/studio/more";

  return (
    <div onClickCapture={guardLeave}>
      <header className="st-top">
        <Link href="/studio" className="st-brand">
          <img src="/icon-square.png" alt="" />
          <span>Studio</span>
        </Link>
        <nav className="st-nav" aria-label="Ana menü">
          {SECTIONS.filter((s) => isOwner || !s.ownerOnly).map((s) => (
            <Link key={s.href} href={s.href} aria-current={isCurrent(pathname, s.href) ? "page" : undefined}>
              {s.label}
              {badge(s.href)}
            </Link>
          ))}
        </nav>
        <div className="st-me">
          {me && <span>{me.fullName}</span>}
          <button className="st-link" onClick={logout}>Çıkış</button>
        </div>
      </header>
      <div className="st-main">{children}</div>
      <nav className="st-bottom" aria-label="Telefon menüsü">
        {PHONE_TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={phoneCurrent === t.href ? "page" : undefined}>
            <t.icon />
            {t.label}
            {badge(t.href)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
