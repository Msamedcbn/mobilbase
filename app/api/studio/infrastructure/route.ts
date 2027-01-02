import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isMailEnabled } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";

type Check = { key: string; label: string; ok: boolean; detail: string };

async function checkDatabase(): Promise<Check> {
  const base = { key: "database", label: "Veritabanı" };
  if (isDbDisabledMode()) return { ...base, ok: true, detail: "Demo kipi: kayıtlar yerel dosyada" };
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ...base, ok: true, detail: `${Date.now() - startedAt} ms içinde yanıt verdi` };
  } catch {
    return { ...base, ok: false, detail: "Yanıt vermiyor" };
  }
}

function configured(key: string, label: string, ok: boolean, whenMissing: string): Check {
  return { key, label, ok, detail: ok ? "Ayarlı" : whenMissing };
}

/** Gerçekten ölçülebilen sistem durumu. Değerleri değil, yalnızca ayarlı olup olmadıklarını döner. */
export async function GET() {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    checks: [
      await checkDatabase(),
      configured("mail", "E-posta gönderimi", isMailEnabled(), "Ayarlı değil, e-posta gönderilmiyor"),
      configured(
        "payments",
        "Abonelik ödemeleri",
        Boolean(process.env.POLAR_ACCESS_TOKEN && process.env.POLAR_WEBHOOK_SECRET),
        "Ayarlı değil, yeni abonelik alınamaz",
      ),
    ],
  });
}
