"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useShopSession } from "@/components/shop/access";
import { canOpen } from "@/lib/shop-nav";

const STEPS = [
  { href: "/dashboard", title: "Ana Sayfa", text: "Günün satışını, giderini ve yapılacak işleri burada görürsünüz." },
  { href: "/pos", title: "Hızlı Satış", text: "Ürünü okutun, müşteriyi seçin, ödemeyi alın. Stok kendiliğinden düşer." },
  { href: "/tamir-takip", title: "Tamir Takip", text: "Cihazı teslim alın, durumunu güncelleyin, müşteriye haber verin." },
  { href: null, title: "Destek", text: "Takıldığınız yerde menünün altındaki Destek düğmesinden bize yazın." },
];

const STORAGE_KEY = "vibegsm_tour_completed";

/** İlk girişte ana sayfanın köşesinde açılan kısa tanıtım. Sayfayı karartmaz, çalışmayı engellemez. */
export function ProductTour() {
  const pathname = usePathname();
  const { user, access } = useShopSession();
  const [index, setIndex] = useState(-1);

  useEffect(() => {
    if (!localStorage.getItem(STORAGE_KEY)) setIndex(0);
  }, []);

  const steps = STEPS.filter((step) => !step.href || canOpen(access, step.href));
  const step = steps[index];
  if (!user || !step || pathname !== "/dashboard") return null;

  const last = index === steps.length - 1;
  const finish = () => {
    localStorage.setItem(STORAGE_KEY, "1");
    setIndex(-1);
  };

  return (
    <section className="tour" aria-label="Kısa tanıtım">
      <h2 className="panel-title">{step.title}</h2>
      <p className="mt-1 text-sm text-slate-600">{step.text}</p>
      <div className="mt-4 flex items-center gap-2">
        {last ? null : <button type="button" className="row-btn -ml-2 mr-auto" onClick={finish}>Tanıtımı kapat</button>}
        {index > 0 && <button type="button" className={`plain-btn ${last ? "ml-auto" : ""}`} onClick={() => setIndex(index - 1)}>Geri</button>}
        <button type="button" className="primary-btn" onClick={last ? finish : () => setIndex(index + 1)}>{last ? "Tamam" : "Sonraki"}</button>
      </div>
    </section>
  );
}
