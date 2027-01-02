"use client";

import { usePathname } from "next/navigation";
import { StudioShell } from "@/components/studio/shell";
import "./studio.css";

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Giriş sayfasında oturum yok; veri yükleyen kabuk açılmaz.
  if (pathname === "/studio/login") return <div className="st">{children}</div>;
  return <StudioShell>{children}</StudioShell>;
}
