import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { readLocalStore } from "@/lib/local-store";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";

/** İşlem geçmişi. `targetId` verilirse yalnızca o firmanın kayıtları döner. */
export async function GET(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const targetId = searchParams.get("targetId") || undefined;
  const take = Math.min(200, Math.max(1, Number(searchParams.get("take")) || 100));

  try {
    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const logs = (store.studioAuditLogs || []).filter((l) => !targetId || l.targetId === targetId);
      return NextResponse.json({ logs: logs.slice(0, take) });
    }
    const logs = await prisma.studioAuditLog.findMany({
      where: targetId ? { targetId } : undefined,
      orderBy: { createdAt: "desc" },
      take,
    });
    return NextResponse.json({ logs });
  } catch (error) {
    console.error("[studio/audit] GET", error);
    return NextResponse.json({ error: "İşlem geçmişi okunamadı." }, { status: 500 });
  }
}
