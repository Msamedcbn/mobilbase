import { NextResponse } from "next/server";
import { localId } from "@/lib/local-store";
import { PLATFORM_KEYS, readPlatformSetting, writePlatformSetting } from "@/lib/platform-settings";
import { requireRole } from "@/lib/auth";
import { logStudioAction } from "@/lib/studio-audit";
import { DEFAULT_PRICING } from "@/lib/studio-pricing-defaults";

type PricingSnapshot = typeof DEFAULT_PRICING;
type PricingHistoryEntry = {
  id: string;
  createdAt: string;
  createdBy: string;
  reason: string;
  snapshot: PricingSnapshot;
};

function readPricing() {
  return readPlatformSetting<PricingSnapshot>(PLATFORM_KEYS.resellerPricing, DEFAULT_PRICING);
}

function readHistory() {
  return readPlatformSetting<PricingHistoryEntry[]>(PLATFORM_KEYS.resellerPricingHistory, []);
}

export async function GET() {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;
  try {
    const pricing = await readPricing();
    const history = await readHistory();
    return NextResponse.json({
      ...DEFAULT_PRICING,
      ...pricing,
      addons: { ...DEFAULT_PRICING.addons, ...(pricing.addons || {}) },
      features: {
        Lite: { ...DEFAULT_PRICING.features.Lite, ...(pricing.features?.Lite || {}) },
        Service: { ...DEFAULT_PRICING.features.Service, ...(pricing.features?.Service || {}) },
        Pro: { ...DEFAULT_PRICING.features.Pro, ...(pricing.features?.Pro || {}) },
        Enterprise: { ...DEFAULT_PRICING.features.Enterprise, ...(pricing.features?.Enterprise || {}) },
      },
      history: history.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Fiyatlar okunamadı" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const { Lite, Service, Pro, Enterprise, freeBranchLimit, branchSurchargePrice, addons, features, reason } = body;

    if (
      typeof Lite !== "number" ||
      typeof Service !== "number" ||
      typeof Pro !== "number" ||
      typeof Enterprise !== "number" ||
      typeof freeBranchLimit !== "number" ||
      typeof branchSurchargePrice !== "number" ||
      Lite < 0 ||
      Service < 0 ||
      Pro < 0 ||
      Enterprise < 0 ||
      freeBranchLimit < 0 ||
      branchSurchargePrice < 0
    ) {
      return NextResponse.json({ error: "Fiyatlar sıfır veya daha büyük bir sayı olmalı." }, { status: 400 });
    }

    const actor = auth.user.fullName || auth.user.email;
    const nextPricing = {
      Lite,
      Service,
      Pro,
      Enterprise,
      freeBranchLimit,
      branchSurchargePrice,
      addons: addons || DEFAULT_PRICING.addons,
      features: features || DEFAULT_PRICING.features,
    };

    const nextHistory = [
      {
        id: localId("pricing-hst"),
        createdAt: new Date().toISOString(),
        createdBy: actor,
        reason: typeof reason === "string" && reason.trim() ? reason.trim() : "Fiyat güncellemesi",
        snapshot: nextPricing,
      },
      ...(await readHistory()),
    ];

    await logStudioAction({
      actor: actor,
      action: "PRICING_UPDATE",
      targetType: "PRICING",
      targetId: "resellerPricing",
      detail: `${Lite}/${Service}/${Pro}/${Enterprise} TL olarak plan fiyatları güncellendi`,
      context: { reason: reason || null },
    });

    await writePlatformSetting(PLATFORM_KEYS.resellerPricing, nextPricing);
    await writePlatformSetting(PLATFORM_KEYS.resellerPricingHistory, nextHistory);
    return NextResponse.json({ success: true, pricing: nextPricing, history: nextHistory });
  } catch (error: any) {
    console.error("[studio/pricing] PUT", error);
    return NextResponse.json({ error: "Fiyatlar kaydedilemedi." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const historyId = typeof body.historyId === "string" ? body.historyId : "";
    const actor = auth.user.fullName || auth.user.email;
    if (!historyId) return NextResponse.json({ error: "Geri dönülecek kayıt seçilmedi." }, { status: 400 });

    const history = await readHistory();
    const item = history.find((x) => x.id === historyId);
    if (!item) return NextResponse.json({ error: "Geçmiş kaydı bulunamadı." }, { status: 404 });

    const revertedPricing = {
      ...DEFAULT_PRICING,
      ...item.snapshot,
      addons: { ...DEFAULT_PRICING.addons, ...(item.snapshot.addons || {}) },
      features: {
        Lite: { ...DEFAULT_PRICING.features.Lite, ...((item.snapshot.features as any)?.Lite || {}) },
        Service: { ...DEFAULT_PRICING.features.Service, ...((item.snapshot.features as any)?.Service || {}) },
        Pro: { ...DEFAULT_PRICING.features.Pro, ...((item.snapshot.features as any)?.Pro || {}) },
        Enterprise: { ...DEFAULT_PRICING.features.Enterprise, ...((item.snapshot.features as any)?.Enterprise || {}) },
      },
    };

    const nextHistory = [
      {
        id: localId("pricing-hst"),
        createdAt: new Date().toISOString(),
        createdBy: actor,
        reason: `${new Date(item.createdAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} tarihli fiyatlara dönüldü`,
        snapshot: revertedPricing,
      },
      ...history,
    ];

    await logStudioAction({
      actor,
      action: "PRICING_REVERT",
      targetType: "PRICING",
      targetId: historyId,
      detail: "Plan fiyatları önceki haline döndürüldü",
    });

    await writePlatformSetting(PLATFORM_KEYS.resellerPricing, revertedPricing);
    await writePlatformSetting(PLATFORM_KEYS.resellerPricingHistory, nextHistory);
    return NextResponse.json({ success: true, pricing: revertedPricing, history: nextHistory });
  } catch (error: any) {
    console.error("[studio/pricing] PATCH", error);
    return NextResponse.json({ error: "Fiyatlar geri alınamadı." }, { status: 500 });
  }
}

