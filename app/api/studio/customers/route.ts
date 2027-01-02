import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { localId, readLocalStore, writeLocalStore } from "@/lib/local-store";
import { hashSync } from "bcryptjs";
import { DEFAULT_ROLE_PERMISSIONS } from "@/lib/role-permissions";
import { logStudioAction } from "@/lib/studio-audit";

const ALLOWED_USER_ROLES = ["ADMIN", "MANAGER", "CASHIER", "TECHNICIAN", "ACCOUNTANT"] as const;
type AllowedUserRole = (typeof ALLOWED_USER_ROLES)[number];

function isSaasTenant(notes: string | null | undefined) {
  if (!notes) return false;
  try {
    const parsed = JSON.parse(notes);
    return Boolean(parsed?.isSaaS);
  } catch {
    return false;
  }
}

export async function GET() {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;

  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    return NextResponse.json({ data: store.customers.filter((c) => isSaasTenant(c.notes)) });
  }

  // Mağazaların perakende müşterileri de aynı tabloda; hepsini çekmemek için önce
  // veritabanında daraltılır, kesin karar JSON okunarak verilir.
  const items = await prisma.customer.findMany({
    where: { notes: { contains: '"isSaaS"' } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ data: items.filter((c) => isSaasTenant(c.notes)) });
}

export async function POST(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const fullName = String(body.fullName ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const email = body.email ? String(body.email).trim() : null;
  const initialPassword = body.initialPassword ? String(body.initialPassword).trim() : "";
  const authorizedPerson = body.authorizedPerson ? String(body.authorizedPerson).trim() : "";
  const initialUserRoleRaw = String(body.initialUserRole ?? "MANAGER").toUpperCase();
  if (!(ALLOWED_USER_ROLES as readonly string[]).includes(initialUserRoleRaw)) {
    return NextResponse.json({ error: "Firma kullanıcısına bu rol verilemez." }, { status: 400 });
  }
  const initialUserRole = initialUserRoleRaw as AllowedUserRole;

  if (!fullName || !phone) {
    return NextResponse.json({ error: "Firma adı ve telefon zorunludur." }, { status: 400 });
  }

  let notesObj: Record<string, unknown> = {};
  try {
    notesObj = body.notes ? JSON.parse(String(body.notes)) : {};
  } catch {
    return NextResponse.json({ error: "Firma bilgisi okunamadı." }, { status: 400 });
  }

  const notes = JSON.stringify({
    ...notesObj,
    isSaaS: true,
    isFrozen: typeof (notesObj as any).isFrozen === "boolean" ? (notesObj as any).isFrozen : false,
    rolePermissions: {
      ...DEFAULT_ROLE_PERMISSIONS,
      ...(typeof notesObj.rolePermissions === "object" && notesObj.rolePermissions ? notesObj.rolePermissions : {}),
    },
  });

  // Aynı e-posta başka bir firmanın kullanıcısındaysa üstüne yazmak o kişiyi
  // kendi firmasından koparır; kayıt açılmadan durdurulur.
  const login = email && initialPassword ? { email: email.toLowerCase(), passwordHash: hashSync(initialPassword, 10) } : null;
  const emailTaken = () =>
    NextResponse.json({ error: "Bu e-posta başka bir kullanıcıda kayıtlı. Farklı bir e-posta yazın." }, { status: 409 });
  const actor = auth.user.fullName || auth.user.email;
  const logCreated = (id: string) =>
    logStudioAction({ actor, action: "TENANT_CREATED", targetType: "TENANT", targetId: id, detail: `${fullName} eklendi` });

  if (isDbDisabledMode()) {
    const store = await readLocalStore();
    const users = store.users ?? [];
    if (login && users.some((u) => u.email.toLowerCase() === login.email)) return emailTaken();

    const created = { id: localId("tenant"), nationalId: null, fullName, phone, email, notes, creditLimit: 0 };
    store.customers.unshift(created);
    if (login) {
      const now = new Date().toISOString();
      users.push({
        id: localId("user"),
        fullName: authorizedPerson || fullName,
        ...login,
        role: initialUserRole,
        isActive: true,
        branchId: null,
        tenantId: created.id,
        createdAt: now,
        updatedAt: now,
      });
      store.users = users;
    }
    await writeLocalStore(store);
    await logCreated(created.id);
    return NextResponse.json({ data: created }, { status: 201 });
  }

  if (login && (await prisma.appUser.findUnique({ where: { email: login.email }, select: { id: true } }))) return emailTaken();

  const created = await prisma.$transaction(async (tx) => {
    const firm = await tx.customer.create({
      data: { fullName, phone, email, notes, creditLimit: Number(body.creditLimit ?? 0) || 0, nationalId: null },
    });
    if (login) {
      await tx.appUser.create({
        data: { fullName: authorizedPerson || fullName, ...login, role: initialUserRole, isActive: true, tenantId: firm.id },
      });
    }
    return firm;
  });
  await logCreated(created.id);
  return NextResponse.json({ data: created }, { status: 201 });
}
