"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Outfit, JetBrains_Mono } from "next/font/google";
import { Sidebar } from "@/components/sidebar";
import { Toaster } from "sonner";
import { SupportBot } from "@/components/support-bot";
import { ProductTour } from "@/components/product-tour";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { ShopIcon } from "@/components/shop/icons";
import { ShopSessionProvider, useShopSession } from "@/components/shop/access";
import { hasModule, moduleForPath } from "@/lib/shop-nav";

// Dashboard-wide typography — same pairing as the POS terminal, so every
// screen the dealer actually works in (not the public marketing site) shares
// one consistent, distinctive type system instead of the generic fallback.
const appSans = Outfit({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-app-sans" });
const appMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-app-mono" });

export function AppChrome({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  const isPublicOrStudio =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/kayit" ||
    pathname === "/story-preview" ||
    pathname === "/neden-vibegsm" ||
    pathname === "/yardim" ||
    pathname === "/gizlilik-ve-kvkk" ||
    pathname === "/takas-hesapla" ||
    pathname?.startsWith("/satin-al") ||
    pathname?.startsWith("/sehirler") ||
    pathname?.startsWith("/servis/") ||
    pathname?.startsWith("/studio") ||
    pathname?.startsWith("/blog") ||
    pathname?.startsWith("/karsilastir") ||
    pathname === "/teknik-servis-programi" ||
    pathname === "/telefoncu-programi" ||
    pathname === "/telefon-alim-sozlesmesi" ||
    pathname === "/veresiye-takip-programi" ||
    pathname?.startsWith("/en-iyi-telefoncu-yazilimlari");

  // POS opens in its own tab as a standalone cash-register terminal — it
  // ships its own topbar and full-height layout, so it must skip the
  // dashboard sidebar/shell entirely rather than being squeezed beside it.
  const isPos = pathname === "/pos";

  if (isPublicOrStudio || isPos) {
    return (
      <div className={`min-h-screen ${isPos ? "shop-theme" : ""} ${appSans.variable}`} style={{ fontFamily: "'Satoshi', 'Plus Jakarta Sans', sans-serif" }}>
        <main className="w-full">{children}</main>
        <Toaster richColors position="top-right" closeButton />
      </div>
    );
  }

  return (
    <ShopSessionProvider>
      <div
        className={`shop-theme app-shell ${appSans.variable} ${appMono.variable}`}
        style={{ fontFamily: "var(--font-app-sans), 'Plus Jakarta Sans', sans-serif" }}
      >
        <MobileHeader onOpen={() => setMobileOpen(true)} />
        <div className={`mobile-backdrop ${mobileOpen ? "open" : ""}`} onClick={() => setMobileOpen(false)} />
        <Sidebar className={`mobile-drawer ${mobileOpen ? "open" : ""}`} onNavigate={() => setMobileOpen(false)} />
        <main className="main-content">
          <ModuleGate pathname={pathname}>{children}</ModuleGate>
        </main>
        <MobileTabBar />
        <ProductTour />
        <SupportBot />
        <Toaster richColors position="top-right" closeButton />
      </div>
    </ShopSessionProvider>
  );
}

function MobileHeader({ onOpen }: { onOpen: () => void }) {
  const { shopName, branding } = useShopSession();
  return (
    <header className="mobile-header md:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={branding.logoUrl || "/icon-square.png"} alt="" className="h-8 w-8 rounded-lg object-cover" />
      <b className="min-w-0 flex-1 truncate">{shopName || "VibeGSM"}</b>
      <button type="button" onClick={onOpen} aria-label="Menüyü aç">
        <ShopIcon name="menu" size={22} />
      </button>
    </header>
  );
}

/** Yönetici, paketinde olmayan modülün sayfasını adresten açabiliyor; boş form yerine nedeni görünsün. */
function ModuleGate({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const { access } = useShopSession();
  const shopModule = moduleForPath(pathname ?? "");
  // Süresi dolan denemede çalışan da ödemeyi başlatabildiği için abonelik sayfası açık kalır.
  const open = !access || !shopModule || hasModule(access, shopModule) || pathname.startsWith("/ayarlar/abonelik");
  if (open) return <>{children}</>;
  return (
    <section className="panel mx-auto mt-10 max-w-md p-8 text-center">
      <h1 className="text-lg font-bold text-slate-900">Bu bölüm hesabınızda kapalı</h1>
      <p className="mt-2 text-sm text-slate-600">
        Açılması için mağaza yöneticinize, yönetici sizseniz menüdeki Destek düğmesinden VibeGSM ekibine yazın.
      </p>
      <a href="/dashboard" className="primary-btn mt-5">Ana sayfaya dön</a>
    </section>
  );
}
