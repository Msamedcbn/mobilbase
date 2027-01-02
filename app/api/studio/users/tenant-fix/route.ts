import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { readLocalStore, writeLocalStore } from "@/lib/local-store";
import { isTenantNotes } from "@/lib/studio-tenant";

/** Firmalar ve mağazaların perakende müşterileri aynı tabloda; yalnızca firmalar döner. */
async function listFirms(): Promise<Array<{ id: string; fullName: string; email: string | null }>> {
  const rows = isDbDisabledMode()
    ? (await readLocalStore()).customers || []
    : await prisma.customer.findMany({
        where: { notes: { contains: "isSaaS" } },
        select: { id: true, fullName: true, email: true, notes: true },
        orderBy: { createdAt: "asc" },
      });
  return rows.filter((c) => isTenantNotes(c.notes)).map((c) => ({ id: c.id, fullName: c.fullName, email: c.email }));
}

/** Hiçbir firmaya bağlı olmayan kullanıcılar. Studio ekibi zaten firmasızdır. */
async function listUnassignedUsers() {
  const isStaff = (role: string) => role === "PLATFORM_OWNER" || role === "STUDIO_OPERATOR";
  if (isDbDisabledMode()) {
    const users = (await readLocalStore()).users || [];
    return users
      .filter((u) => !u.tenantId && !isStaff(u.role))
      .map((u) => ({ id: u.id, fullName: u.fullName, email: u.email, role: u.role as string, createdAt: u.createdAt }));
  }
  return prisma.appUser.findMany({
    where: { role: { notIn: ["PLATFORM_OWNER", "STUDIO_OPERATOR"] }, tenantId: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, fullName: true, email: true, role: true, createdAt: true },
  });
}

async function assign(links: Array<{ userId: string; tenantId: string }>) {
  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    for (const { userId, tenantId } of links) {
      const user = (store.users || []).find((u) => u.id === userId);
      if (user) Object.assign(user, { tenantId, updatedAt: new Date().toISOString() });
    }
    await writeLocalStore(store);
    return;
  }
  await prisma.$transaction(
    links.map(({ userId, tenantId }) => prisma.appUser.update({ where: { id: userId }, data: { tenantId } })),
  );
}

export async function GET() {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;
  const [users, tenants] = await Promise.all([listUnassignedUsers(), listFirms()]);
  return NextResponse.json({ users, tenants });
}

export async function POST(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const body = await req.json().catch(() => ({}));
  const [users, firms] = await Promise.all([listUnassignedUsers(), listFirms()]);

  if (body?.auto) {
    const firmByEmail = new Map(firms.filter((f) => f.email).map((f) => [f.email!.toLowerCase(), f.id]));
    const links = users.flatMap((u) => {
      const tenantId = firmByEmail.get(u.email.toLowerCase());
      return tenantId ? [{ userId: u.id, tenantId }] : [];
    });
    await assign(links);
    const unresolved = users.length - links.length;
    return NextResponse.json({
      success: true,
      fixed: links.length,
      unresolved,
      message: links.length ? `${links.length} kullanıcı firmasına bağlandı.` : "E-postası bir firmayla eşleşen kullanıcı yok.",
    });
  }

  const userId = String(body?.userId || "").trim();
  const tenantId = String(body?.tenantId || "").trim();
  if (!userId || !tenantId) return NextResponse.json({ error: "Kullanıcı ve firma seçin." }, { status: 400 });
  if (!users.some((u) => u.id === userId)) {
    return NextResponse.json({ error: "Kullanıcı bulunamadı ya da zaten bir firmaya bağlı." }, { status: 404 });
  }
  if (!firms.some((f) => f.id === tenantId)) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });

  await assign([{ userId, tenantId }]);
  return NextResponse.json({ success: true, message: "Kullanıcı firmaya bağlandı." });
}
