import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { isValidImei } from "@/lib/imei";
import { ANNUAL_DISCOUNT_PCT, PLAN_PRICE_TRY } from "@/lib/subscription-plans";
import { middleware } from "@/middleware";

const paths = sitemap().map((entry) => new URL(entry.url).pathname);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

describe("arama motorlarına açık sayfalar", () => {
  it("yeni sayfalar site haritasında", () => {
    expect(paths).toContain("/telefoncu-programi");
    expect(paths).toContain("/telefon-alim-sozlesmesi");
  });

  it("site haritasındaki hiçbir sayfa giriş ekranına yönlenmez", async () => {
    for (const path of paths) {
      const response = await middleware(new NextRequest(`https://ornek.test${path}`));
      expect(response.headers.get("location"), path).toBeNull();
    }
  });

  it("robots.txt site haritasındaki hiçbir sayfayı engellemez", () => {
    const rules = robots().rules as { disallow: string[] };
    for (const path of paths) {
      expect(rules.disallow.filter((rule) => path.startsWith(rule)), path).toEqual([]);
    }
  });

  it("tanıtım sayfalarında eski fiyat ve eski paketler kalmadı", () => {
    const files = [
      "app/layout.tsx",
      ...["neden-vibegsm", "karsilastir", "en-iyi-telefoncu-yazilimlari-2026", "teknik-servis-programi", "veresiye-takip-programi", "sehirler", "kayit"].flatMap((d) => sources(join("app", d))),
    ];
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/\b750\b|4 farklı paket/);
    }
  });

  it("yıllık fiyat, sitede yazan indirim oranını gerçekten verir", () => {
    expect(PLAN_PRICE_TRY.annual).toBe((PLAN_PRICE_TRY.monthly * 12 * (100 - ANNUAL_DISCOUNT_PCT)) / 100);
  });

  it("ana sayfada uydurma müşteri yorumu ve ölçülmemiş oran yok", () => {
    const source = readFileSync("components/landing-page.tsx", "utf8");
    expect(source).not.toMatch(/Ahmet K\.|Zeynep D\.|Mehmet S\.|TESTIMONIALS|<blockquote|Operasyonel verimlilik/);
  });

  it("şehir sayfaları orada dükkânımız varmış gibi işaretlenmez", () => {
    expect(readFileSync("app/sehirler/[city]/page.tsx", "utf8")).not.toContain("LocalBusiness");
  });
});

describe("IMEI denetimi", () => {
  it("doğru numarayı kabul eder, boşluk ve tireyi yok sayar", () => {
    expect(isValidImei("490154203237518")).toBe(true);
    expect(isValidImei("49-015420-323751-8")).toBe(true);
  });

  it("yanlış yazılan, eksik ve sıfırlardan oluşan numarayı reddeder", () => {
    expect(isValidImei("490154203237519")).toBe(false);
    expect(isValidImei("49015420323751")).toBe(false);
    expect(isValidImei("000000000000000")).toBe(false);
    expect(isValidImei("49015420323751a")).toBe(false);
  });
});
