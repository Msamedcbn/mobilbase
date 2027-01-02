import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { normalizeCrmTask } from "@/lib/studio-crm";
import { updateFirm } from "@/lib/studio-firm-store";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const { tenantId: rawTenantId, id: _ignored, ...patch } = await req.json();
  const tenantId = String(rawTenantId || "").trim();
  if (!tenantId) return NextResponse.json({ error: "Firma seçilmedi." }, { status: 400 });

  const updated = await updateFirm(tenantId, (meta) => ({
    ...meta,
    crmTasks: (Array.isArray(meta.crmTasks) ? meta.crmTasks : []).map((task: any) =>
      task?.id === params.id ? normalizeCrmTask({ ...task, ...patch, updatedAt: new Date().toISOString() }) : task,
    ),
  }));
  if (!updated) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });
  return NextResponse.json({ success: true });
}
