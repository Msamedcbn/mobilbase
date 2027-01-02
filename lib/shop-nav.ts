import { resolveRolePermissions } from "@/lib/role-permissions";

/** Mağaza panelinin menüsü ve hangi sayfanın hangi modüle ait olduğu. Menü, telefon çubuğu ve middleware buradan okur. */
export type ShopModule = "pos" | "repairs" | "stock" | "invoicing" | "buyback" | "branches";
export type NavItem = { href: string; label: string; short?: string; module?: ShopModule; newTab?: boolean };
export type ShopAccess = {
  role: string;
  permissions: Record<string, string[]>;
  modules: Record<string, boolean>;
};

export const NAV_SECTIONS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Genel",
    items: [
      { href: "/dashboard", label: "Ana Sayfa" },
      { href: "/hizli-yonetim", label: "Hızlı Yönetim" },
      { href: "/uyarilar", label: "Uyarılar" },
      { href: "/veri-analizi", label: "Kâr Zarar ve Analiz", short: "Analiz", module: "invoicing" },
    ],
  },
  {
    title: "Satış ve müşteri",
    items: [
      { href: "/pos", label: "Hızlı Satış (POS)", short: "Satış", module: "pos", newTab: true },
      { href: "/taksit-yonetimi", label: "Taksit Yönetimi", short: "Taksitler", module: "invoicing" },
      { href: "/kurumsal-teklifler", label: "Kurumsal Teklifler", short: "Teklifler", module: "invoicing" },
      { href: "/musteriler-veresiye", label: "Müşteriler ve Cari", short: "Müşteriler", module: "invoicing" },
    ],
  },
  {
    title: "Teknik servis",
    items: [
      { href: "/tamir-takip", label: "Tamir Takip", short: "Servis", module: "repairs" },
      { href: "/parca-fiyatlari", label: "Parça ve Onarım Fiyatları", short: "Parça fiyatı", module: "repairs" },
      { href: "/ic-servis-dongusu", label: "İç Servis Döngüsü", short: "İç servis", module: "stock" },
    ],
  },
  {
    title: "Stok ve tedarik",
    items: [
      { href: "/stok", label: "Stok Yönetimi", short: "Stok", module: "stock" },
      { href: "/seri-no-takip", label: "Seri No / IMEI Takibi", short: "IMEI takibi", module: "stock" },
      { href: "/toptan-alim-satis", label: "Toptan Alış ve Tedarik", short: "Toptan", module: "stock" },
      { href: "/distributor-ithalat", label: "Distribütör İthalat", short: "Distribütör", module: "stock" },
      { href: "/buyback/backoffice", label: "Cihaz Alımı", module: "buyback" },
      { href: "/ikinci-el", label: "İkinci El İşlemleri", short: "İkinci el", module: "buyback" },
    ],
  },
  {
    title: "Finans ve ekip",
    items: [
      { href: "/giderler", label: "İşletme Giderleri", short: "Giderler", module: "invoicing" },
      { href: "/vadeli-alis-borclari", label: "Vadeli Alış Borçları", short: "Borçlar", module: "invoicing" },
      { href: "/banka", label: "Kasa ve Banka", module: "invoicing" },
      { href: "/personel-yonetimi", label: "Personel ve Hakediş", short: "Personel", module: "branches" },
      { href: "/denetim-kayitlari", label: "Denetim Kayıtları", short: "Denetim", module: "branches" },
      { href: "/subeler", label: "Şube Yönetimi", short: "Şubeler", module: "branches" },
      { href: "/ayarlar", label: "Sistem Ayarları", short: "Ayarlar", module: "branches" },
      { href: "/yardim", label: "Yardım Merkezi", short: "Yardım", newTab: true },
    ],
  },
];

const ITEMS = NAV_SECTIONS.flatMap((section) => section.items);

export function navItem(href: string): NavItem {
  const item = ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`Menüde olmayan sayfa: ${href}`);
  return item;
}

const isUnder = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export function moduleForPath(path: string): ShopModule | null {
  if (isUnder(path, "/buyback")) return "buyback";
  return ITEMS.find((item) => isUnder(path, item.href))?.module ?? null;
}

/** Kaydı olmayan modül açık sayılır. Şube sayfalarını stok yetkisi olan da görür. */
export function hasModule(access: ShopAccess | null, module: ShopModule): boolean {
  if (!access) return false;
  if (access.role === "PLATFORM_OWNER") return true;
  if (access.modules[module] === false) return false;
  const granted = access.permissions[access.role] ?? [];
  return granted.includes(module) || (module === "branches" && granted.includes("stock"));
}

export function canOpen(access: ShopAccess | null, path: string): boolean {
  if (!access) return false;
  const needed = moduleForPath(path);
  return !needed || hasModule(access, needed);
}

/** Oturum çerezindeki kullanıcıdan erişim bilgisi. */
export function accessOf(user: { role: string; rolePermissions?: unknown; activeModules?: Record<string, boolean> }): ShopAccess {
  return { role: user.role, permissions: resolveRolePermissions(user.rolePermissions), modules: user.activeModules ?? {} };
}

export const isManager = (role: string) => ["PLATFORM_OWNER", "ADMIN", "MANAGER"].includes(role);

/** Ciro, gider ve kâr: yöneticiler ile finans yetkisi verilmiş çalışanlar görür. */
export function canSeeFinance(access: ShopAccess): boolean {
  return isManager(access.role) || (access.permissions[access.role] ?? []).includes("invoicing");
}

const API_MODULES: Array<[ShopModule, string[]]> = [
  ["branches", ["/api/branches"]],
  ["pos", ["/api/pos"]],
  ["buyback", ["/api/buyback"]],
  ["repairs", ["/api/repairs", "/api/devices", "/api/device-models"]],
  ["stock", ["/api/products", "/api/stock-items", "/api/distributors", "/api/trade-in"]],
  ["invoicing", ["/api/invoices", "/api/banks", "/api/expenses", "/api/installments", "/api/account-entries", "/api/supplier-debts"]],
];

export function apiModuleForPath(path: string): ShopModule | null {
  return API_MODULES.find(([, prefixes]) => prefixes.some((prefix) => path.startsWith(prefix)))?.[0] ?? null;
}

/**
 * Başka bir bölümün de ihtiyaç duyduğu adresler. Kasa, ürün listesini ve
 * hesap adlarını okuyamadan satış yapamaz; listeyi değiştirmek yine asıl
 * bölümün yetkisini ister.
 */
const SHARED_API: Array<[method: string, path: string, modules: ShopModule[]]> = [
  ["GET", "/api/products", ["pos", "invoicing"]],
  ["GET", "/api/branches", ["pos", "invoicing"]],
  ["GET", "/api/banks", ["pos", "repairs"]],
  ["GET", "/api/installments/settings", ["pos"]],
  ["POST", "/api/invoices/e-archive", ["pos"]],
];

export function canCallApi(access: ShopAccess | null, method: string, path: string): boolean {
  const needed = apiModuleForPath(path);
  if (!needed || hasModule(access, needed)) return true;
  return SHARED_API.some(([m, p, modules]) => m === method && p === path && modules.some((other) => hasModule(access, other)));
}

/** Alış fiyatı: stok yetkisi olanlar ile ciroyu görebilenler. */
export const canSeeCost = (access: ShopAccess) => hasModule(access, "stock") || canSeeFinance(access);
