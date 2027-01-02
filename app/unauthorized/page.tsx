"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useShopSession } from "@/components/shop/access";

export default function UnauthorizedPage() {
  const router = useRouter();
  const { user } = useShopSession();
  // Yönetici her bölüme yetkilidir; onu durduran yalnızca pakette kapalı olan bölümdür.
  const isManager = user?.role === "ADMIN" || user?.role === "MANAGER";
  return (
    <section className="!max-w-md">
      <div className="panel mt-8 p-8">
        <h1 className="text-xl font-bold text-slate-900">{isManager ? "Bu bölüm paketinizde kapalı" : "Bu sayfaya yetkiniz yok"}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {isManager
            ? "Açtırmak için menüdeki Destek bölümünden yazın."
            : "Erişmeniz gerekiyorsa mağaza yöneticinizden yetki isteyin."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard" className="primary-btn">Ana Sayfa</Link>
          <button type="button" className="plain-btn" onClick={() => router.back()}>Geri dön</button>
        </div>
      </div>
    </section>
  );
}
