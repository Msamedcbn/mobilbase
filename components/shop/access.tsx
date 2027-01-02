"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ShopAccess } from "@/lib/shop-nav";

export type ShopUser = { fullName: string; email: string; role: string; isTrial?: boolean; trialExpiresAt?: string };
type ShopSession = {
  user: ShopUser | null;
  shopName: string;
  branding: { accentColor?: string; logoUrl?: string };
  access: ShopAccess | null;
};

const EMPTY: ShopSession = { user: null, shopName: "", branding: {}, access: null };
const ShopSessionContext = createContext<ShopSession>(EMPTY);

export const useShopSession = () => useContext(ShopSessionContext);

export function ShopSessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState(EMPTY);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((json) => {
        if (!json.user) return;
        setSession({
          user: json.user,
          shopName: json.tenantName ?? "",
          branding: json.branding ?? {},
          access: { role: json.user.role, permissions: json.rolePermissions ?? {}, modules: json.activeModules ?? {} },
        });
      })
      .catch(() => {});
  }, []);

  // Firmanın kendi rengi, panelin vurgu rengini değiştirir.
  useEffect(() => {
    const color = session.branding.accentColor;
    if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return;
    const darker = [1, 3, 5].map((i) => Math.max(0, parseInt(color.slice(i, i + 2), 16) - 35));
    document.documentElement.style.setProperty("--brand", color);
    document.documentElement.style.setProperty("--brand-dark", `rgb(${darker.join(", ")})`);
  }, [session.branding.accentColor]);

  return <ShopSessionContext.Provider value={session}>{children}</ShopSessionContext.Provider>;
}

const ROLE_LABELS: Record<string, string> = {
  PLATFORM_OWNER: "Platform Sahibi",
  STUDIO_OPERATOR: "Studio Operatörü",
  ADMIN: "Yönetici",
  MANAGER: "Müdür",
  ACCOUNTANT: "Muhasebeci",
  CASHIER: "Kasiyer",
  TECHNICIAN: "Teknisyen",
};
export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.href = "/login";
}
