"use client";

import Link from "next/link";
import { ShopIcon } from "@/components/shop/icons";
import { useShopSession } from "@/components/shop/access";
import { canOpen, navItem } from "@/lib/shop-nav";

const TILES = [
  "/pos", "/tamir-takip", "/stok", "/toptan-alim-satis",
  "/musteriler-veresiye", "/taksit-yonetimi", "/giderler", "/banka",
  "/seri-no-takip", "/kurumsal-teklifler", "/buyback/backoffice", "/uyarilar",
  "/personel-yonetimi", "/subeler", "/veri-analizi",
].map(navItem);

/** Telefon ana sayfasındaki kısayollar; bilgisayarda yan menü var. */
export function MobileQuickGrid() {
  const { access } = useShopSession();
  const tiles = [...TILES, { href: "/ayarlar/abonelik", label: "Aboneliğim", short: undefined }].filter((t) => canOpen(access, t.href));
  return (
    <nav className="grid grid-cols-4 gap-x-2 gap-y-4 md:hidden" aria-label="Kısayollar">
      {tiles.map((tile) => (
        <Link key={tile.href} href={tile.href} className="tile">
          <span><ShopIcon name={tile.href} size={23} /></span>
          {tile.short ?? tile.label}
        </Link>
      ))}
    </nav>
  );
}
