import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { readLocalStore } from "@/lib/local-store";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";

/** Firmanın sistemi gerçekten ne kadar kullandığı: şubeler ve son 30 günün kayıt sayıları. */
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;

  const tenantId = params.id;
  const since = new Date(Date.now() - 30 * 86_400_000);

  try {
    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const branches = (store.branches || []).filter((b) => b.tenantId === tenantId);
      const branchIds = new Set(branches.map((b) => b.id));
      const income = (store.transactions || []).filter((t) => t.tenantId === tenantId && t.type === "INCOME");
      const last = (rows: typeof income) => rows.map((t) => t.createdAt).sort().at(-1) ?? null;
      return NextResponse.json({
        branches: branches.map((b) => ({ id: b.id, name: b.name, lastIncomeAt: last(income.filter((t) => t.branchId === b.id)) })),
        incomeLast30: income.filter((t) => new Date(t.createdAt) >= since).length,
        repairsLast30: (store.repairs || []).filter(
          (r: any) => r.branchId && branchIds.has(r.branchId) && new Date(r.receivedAt) >= since,
        ).length,
        userCount: (store.users || []).filter((u) => u.tenantId === tenantId && u.isActive !== false).length,
      });
    }

    const [branches, lastIncome, incomeLast30, repairsLast30, userCount] = await Promise.all([
      prisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.transaction.groupBy({ by: ["branchId"], where: { tenantId, type: "INCOME" }, _max: { createdAt: true } }),
      prisma.transaction.count({ where: { tenantId, type: "INCOME", createdAt: { gte: since } } }),
      prisma.repairRecord.count({ where: { receivedAt: { gte: since }, device: { customer: { tenantId } } } }),
      prisma.appUser.count({ where: { tenantId, isActive: true } }),
    ]);
    const lastByBranch = new Map(lastIncome.map((row) => [row.branchId, row._max.createdAt]));
    return NextResponse.json({
      branches: branches.map((b) => ({ ...b, lastIncomeAt: lastByBranch.get(b.id)?.toISOString() ?? null })),
      incomeLast30,
      repairsLast30,
      userCount,
    });
  } catch (error) {
    console.error("[studio/activity] GET", error);
    return NextResponse.json({ error: "Kullanım bilgisi okunamadı." }, { status: 500 });
  }
}
