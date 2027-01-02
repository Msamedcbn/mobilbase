"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShopIcon } from "@/components/shop/icons";
import { useShopSession } from "@/components/shop/access";
import { canOpen } from "@/lib/shop-nav";

const LEFT = [{ href: "/dashboard", label: "Ana sayfa" }, { href: "/stok", label: "Stok" }];
const RIGHT = [{ href: "/tamir-takip", label: "Servis" }, { href: "/hesabim", label: "Hesabım" }];

/** Telefonda alt gezinme çubuğu; kasa, asıl iş olduğu için ortada ve büyük durur. */
export function MobileTabBar() {
  const pathname = usePathname();
  const { access } = useShopSession();
  const tab = ({ href, label }: { href: string; label: string }) =>
    canOpen(access, href) ? (
      <Link key={href} href={href} className={`tab-link${pathname === href ? " active" : ""}`} aria-current={pathname === href ? "page" : undefined}>
        <ShopIcon name={href} size={21} />
        {label}
      </Link>
    ) : null;

  return (
    <nav className="tab-bar md:hidden" aria-label="Hızlı gezinme">
      {LEFT.map(tab)}
      {/* Telefonda yeni sekmeden geri dönmek zor; kasa aynı sekmede açılır. */}
      {canOpen(access, "/pos") && (
        <Link href="/pos" className="tab-link tab-pos">
          <span><ShopIcon name="/pos" size={24} /></span>
          Satış
        </Link>
      )}
      {RIGHT.map(tab)}
    </nav>
  );
}
