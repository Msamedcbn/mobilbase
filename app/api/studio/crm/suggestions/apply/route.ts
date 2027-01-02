import { NextResponse } from "next/server";
import { findTenantById, updateTenantMetadata } from "@/lib/tenant-store";
import { isTenantNotes } from "@/lib/studio-tenant";
import { requireRole } from "@/lib/auth";
import { DEFAULT_CRM_FIELDS, inferSuggestions, normalizeCrmTask } from "@/lib/studio-crm";

function parseMeta(notes: string | null) {
  if (!notes) return { isSaaS: false } as any;
  try {
    const parsed = JSON.parse(notes);
    if (!parsed?.isSaaS) return { isSaaS: false } as any;
    return {
      ...DEFAULT_CRM_FIELDS,
      ...parsed,
      leadHistory: Array.isArray(parsed.leadHistory) ? parsed.leadHistory : [],
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
      crmTasks: (parsed.crmTasks || []).map((x: any) => normalizeCrmTask(x)),
    };
  } catch {
    return { isSaaS: false } as any;
  }
}

export async function POST(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const tenantId = String(body?.tenantId || "").trim();
  const suggestionType = String(body?.suggestionType || "").trim();
  if (!tenantId || !suggestionType) {
    return NextResponse.json({ error: "Firma ve öneri seçilmedi." }, { status: 400 });
  }

  const applyToMeta = (meta: any, fullName: string) => {
    const suggestions = inferSuggestions({
      tenantId,
      tenantName: fullName,
      leadStatus: meta.leadStatus || "LEAD",
      leadHistory: meta.leadHistory || [],
      nextActionDate: meta.nextActionDate,
      expectedDealAmount: Number(meta.expectedDealAmount || 0),
      planPrice: meta.plan === "Enterprise" ? 3500 : meta.plan === "Pro" ? 1500 : meta.plan === "Service" ? 990 : 750,
      openTicketCount: (meta.tickets || []).filter((t: any) => t.status !== "RESOLVED").length,
      ownerUserId: meta.ownerUserId || "",
    });
    const suggestion = suggestions.find((s) => s.type === suggestionType);
    if (!suggestion) {
      return { error: "Bu öneri artık geçerli değil." };
    }

    const newTask = normalizeCrmTask({
      ...suggestion.suggestedTask,
      id: `crm-task-${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      source: "SUGGESTION",
    });

    const note = {
      date: new Date().toISOString().split("T")[0],
      note: `Öneriden görev oluşturuldu: ${suggestion.title}`,
      author: "StudioCRM",
    };

    return { task: newTask, note };
  };

  const firm = await findTenantById(tenantId);
  if (!firm || !isTenantNotes(firm.notes)) return NextResponse.json({ error: "Firma bulunamadı." }, { status: 404 });
  const result = applyToMeta(parseMeta(firm.notes), firm.fullName);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  const { task, note } = result;

  await updateTenantMetadata(tenantId, (meta) => ({
    ...meta,
    crmTasks: [task, ...(Array.isArray(meta.crmTasks) ? meta.crmTasks : [])],
    leadHistory: [note, ...(Array.isArray(meta.leadHistory) ? meta.leadHistory : [])],
  }));
  return NextResponse.json({ success: true, task });
}
