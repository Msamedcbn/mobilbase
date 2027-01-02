import { NextResponse } from "next/server";
import { hashSync } from "bcryptjs";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { readLocalStore, writeLocalStore } from "@/lib/local-store";
import { parseTenantMetadata, stringifyTenantMetadata, type TenantMetadata } from "@/lib/tenant-metadata";
import { logStudioAction } from "@/lib/studio-audit";

/**
 * Dondurma yalnızca o an açık olan kullanıcıları kapatır ve kimlerini not eder;
 * çözülünce sadece onlar açılır. Mağazanın önceden kapattığı kişi geri gelmez.
 */
function applyFreeze(meta: TenantMetadata, freeze: boolean, activeUserIds: string[]) {
  if (freeze) {
    const closed = new Set([...((meta.frozenUserIds as string[] | undefined) ?? []), ...activeUserIds]);
    return { meta: { ...meta, isSaaS: true, isFrozen: true, frozenUserIds: [...closed] }, reopen: null };
  }
  const { frozenUserIds, ...rest } = meta;
  // Bu liste tutulmadan önce dondurulmuş firmalarda kimin açık olduğu bilinmiyor.
  return { meta: { ...rest, isSaaS: true, isFrozen: false }, reopen: (frozenUserIds as string[] | undefined) ?? "ALL" as const };
}

type TenantAdminAction = "FREEZE" | "UNFREEZE" | "RESET_PASSWORD";

function resolvePrimaryLocalUser(store: Awaited<ReturnType<typeof readLocalStore>>, tenantId: string, tenantEmail: string | null) {
  const users = (store.users || []).filter((u) => u.tenantId === tenantId);
  if (!users.length) return null;
  const byEmail = tenantEmail ? users.find((u) => u.email.toLowerCase() === tenantEmail.toLowerCase()) : null;
  if (byEmail) return byEmail;
  return [...users].sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime())[0];
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const tenantId = params.id;
  const body = await req.json();
  const action = String(body?.action || "") as TenantAdminAction;

  if (!["FREEZE", "UNFREEZE", "RESET_PASSWORD"].includes(action)) {
    return NextResponse.json({ error: "Geçersiz işlem." }, { status: 400 });
  }

  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5) {
    return NextResponse.json({ error: "Bu işlem için en az 5 karakterlik bir gerekçe yazın." }, { status: 400 });
  }

  if (action === "RESET_PASSWORD") {
    const newPassword = String(body?.newPassword || "");
    const confirmPassword = String(body?.confirmPassword || "");
    if (newPassword.length < 6) {
      return NextResponse.json({ error: "Yeni şifre en az 6 karakter olmalı." }, { status: 400 });
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json({ error: "İki şifre aynı değil." }, { status: 400 });
    }

    if (isDbDisabledMode()) {
      const store = await readLocalStore();
      const tenant = store.customers.find((c) => c.id === tenantId);
      if (!tenant) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });

      const user = resolvePrimaryLocalUser(store, tenantId, tenant.email);
      if (!user) return NextResponse.json({ error: "Bu firmanın kullanıcısı yok." }, { status: 404 });

      user.passwordHash = hashSync(newPassword, 10);
      user.isActive = true;
      user.updatedAt = new Date().toISOString();
      await writeLocalStore(store);
      await logStudioAction({
        actor: auth.user.fullName || auth.user.email,
        action: "PASSWORD_RESET",
        targetType: "TENANT",
        targetId: tenantId,
        detail: reason,
      });
      return NextResponse.json({ success: true, message: "Firmanın ana kullanıcısının şifresi değiştirildi." });
    }

    const tenant = await prisma.customer.findUnique({ where: { id: tenantId }, select: { id: true, email: true } });
    if (!tenant) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });

    const users = await prisma.appUser.findMany({
      where: { tenantId },
      orderBy: { createdAt: "asc" },
    });
    const primary =
      (tenant.email ? users.find((u) => u.email.toLowerCase() === tenant.email!.toLowerCase()) : null) || users[0];
    if (!primary) {
      return NextResponse.json({ error: "Bu firmanın kullanıcısı yok." }, { status: 404 });
    }

    await prisma.appUser.update({
      where: { id: primary.id },
      data: { passwordHash: hashSync(newPassword, 10), isActive: true },
    });
    await logStudioAction({
      actor: auth.user.fullName || auth.user.email,
      action: "PASSWORD_RESET",
      targetType: "TENANT",
      targetId: tenantId,
      detail: reason,
    });
    return NextResponse.json({ success: true, message: "Firmanın ana kullanıcısının şifresi değiştirildi." });
  }

  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    const tenantIndex = store.customers.findIndex((c) => c.id === tenantId);
    if (tenantIndex === -1) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });

    const freeze = action === "FREEZE";
    const members = (store.users || []).filter((u) => u.tenantId === tenantId);
    const { meta, reopen } = applyFreeze(
      parseTenantMetadata(store.customers[tenantIndex].notes),
      freeze,
      members.filter((u) => u.isActive !== false).map((u) => u.id),
    );
    store.customers[tenantIndex].notes = stringifyTenantMetadata(meta);
    for (const member of members) {
      if (!freeze && reopen !== "ALL" && !reopen?.includes(member.id)) continue;
      member.isActive = !freeze;
      member.updatedAt = new Date().toISOString();
    }
    await writeLocalStore(store);
    await logStudioAction({
      actor: auth.user.fullName || auth.user.email,
      action: action === "FREEZE" ? "TENANT_FROZEN" : "TENANT_UNFROZEN",
      targetType: "TENANT",
      targetId: tenantId,
      detail: reason,
    });
    return NextResponse.json({
      success: true,
      message: action === "FREEZE" ? "Firma donduruldu, kullanıcılarının girişi kapandı." : "Firma yeniden açıldı.",
    });
  }

  const tenant = await prisma.customer.findUnique({ where: { id: tenantId }, select: { notes: true } });
  if (!tenant) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });
  const freeze = action === "FREEZE";
  const activeUsers = await prisma.appUser.findMany({ where: { tenantId, isActive: true }, select: { id: true } });
  const { meta, reopen } = applyFreeze(parseTenantMetadata(tenant.notes), freeze, activeUsers.map((u) => u.id));

  await prisma.$transaction([
    prisma.customer.update({
      where: { id: tenantId },
      data: { notes: stringifyTenantMetadata(meta) },
    }),
    prisma.appUser.updateMany({
      where: { tenantId, ...(!freeze && Array.isArray(reopen) ? { id: { in: reopen } } : {}) },
      data: { isActive: !freeze },
    }),
  ]);

  await logStudioAction({
    actor: auth.user.fullName || auth.user.email,
    action: action === "FREEZE" ? "TENANT_FROZEN" : "TENANT_UNFROZEN",
    targetType: "TENANT",
    targetId: tenantId,
    detail: reason,
  });

  return NextResponse.json({
    success: true,
    message: action === "FREEZE" ? "Firma donduruldu, kullanıcılarının girişi kapandı." : "Firma yeniden açıldı.",
  });
}
