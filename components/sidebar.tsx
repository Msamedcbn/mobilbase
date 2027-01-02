"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ShopIcon } from "@/components/shop/icons";
import { logout, roleLabel, useShopSession } from "@/components/shop/access";
import { openSupport } from "@/components/support-bot";
import { canOpen, NAV_SECTIONS, type NavItem } from "@/lib/shop-nav";

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const props = {
    id: `nav-${item.href.slice(1).replace(/\//g, "-")}`,
    className: `sidebar-nav-link${active ? " active" : ""}`,
    "aria-current": active ? ("page" as const) : undefined,
  };
  const body = (
    <>
      <ShopIcon name={item.href} />
      <span className="truncate">{item.label}</span>
    </>
  );
  // Kasa ekranı ve yardım merkezi, yarım kalan iş kapanmasın diye ayrı sekmede açılır.
  return item.newTab ? (
    <a {...props} href={item.href} target="_blank" rel="noopener noreferrer">
      {body}
      <ShopIcon name="yeni-sekme" size={13} className="ml-auto opacity-60" />
    </a>
  ) : (
    <Link {...props} href={item.href} onClick={onNavigate}>
      {body}
    </Link>
  );
}

export function Sidebar({ onNavigate, className = "" }: { onNavigate?: () => void; className?: string }) {
  const pathname = usePathname();
  const { user, shopName, branding, access } = useShopSession();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const nav = useRef<HTMLElement>(null);
  const ready = Boolean(user);
  // Uzun menüde açık olan sayfanın satırı katın altında kalmasın.
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname, ready]);
  const trialDaysLeft = user?.isTrial && user.trialExpiresAt
    ? Math.max(0, Math.ceil((new Date(user.trialExpiresAt).getTime() - Date.now()) / 86_400_000))
    : null;

  return (
    <aside className={`sidebar-shell ${className}`}>
      <div className="sidebar-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={branding.logoUrl || "/icon-square.png"} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
        <div className="min-w-0">
          <p className="break-words text-[15px] font-bold leading-tight text-slate-900">{shopName || "VibeGSM"}</p>
          {shopName && shopName !== "VibeGSM" && <p className="mt-0.5 text-xs text-slate-500">VibeGSM</p>}
        </div>
      </div>

      <nav ref={nav} className="sidebar-nav" aria-label="Ana menü">
        {trialDaysLeft !== null && (
          <Link href="/ayarlar/abonelik" onClick={onNavigate} className="sidebar-trial">
            <span>Deneme: {trialDaysLeft > 0 ? `${trialDaysLeft} gün kaldı` : "son gün"}</span>
            <b>Abone ol</b>
          </Link>
        )}
        {!ready && (
          <div aria-hidden="true" className="sidebar-wait">
            {Array.from({ length: 8 }, (_, i) => <span key={i} />)}
          </div>
        )}
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter((item) => canOpen(access, item.href));
          return items.length === 0 ? null : (
            <div key={section.title}>
              <p className="sidebar-group">{section.title}</p>
              {items.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item.href)} onNavigate={onNavigate} />
              ))}
            </div>
          );
        })}
      </nav>

      <div className="sidebar-foot">
        {user && (
          <Link href="/hesabim" onClick={onNavigate} className="sidebar-user">
            <span className="sidebar-avatar">{user.fullName.slice(0, 1).toLocaleUpperCase("tr-TR")}</span>
            <span className="min-w-0">
              <b className="block truncate text-sm font-semibold text-slate-900">{user.fullName}</b>
              <span className="text-xs text-slate-500">{roleLabel(user.role)}</span>
            </span>
          </Link>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" id="support-bot-button" onClick={() => { onNavigate?.(); openSupport(); }} className="sidebar-action">
            <ShopIcon name="destek" size={16} /> Destek
          </button>
          <button type="button" onClick={logout} className="sidebar-action">
            <ShopIcon name="cikis" size={16} /> Çıkış
          </button>
        </div>
      </div>
    </aside>
  );
}
