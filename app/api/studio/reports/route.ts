import { pdfText } from "@/lib/pdf-text";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { readLocalStore } from "@/lib/local-store";
import { isDbDisabledMode } from "@/lib/runtime-mode";
import { prisma } from "@/lib/prisma";
import { addMonths, todayIso } from "@/lib/studio-date";
import { makeRenewalSuggestion, openCharges, summarizeLedger, type PricingModel } from "@/lib/studio-finance";
import { formatDate } from "@/lib/studio-format";
import { LEDGER_CATEGORY_LABEL } from "@/lib/studio-invoice";
import { isSubscriber, isTenantNotes, leadStage, readTenantMeta } from "@/lib/studio-tenant";
import { DEFAULT_PRICING } from "@/lib/studio-pricing-defaults";
import { PLATFORM_KEYS, readPlatformSetting } from "@/lib/platform-settings";
import PDFDocument from "pdfkit";

export async function GET(req: Request) {
  const auth = requireRole(["PLATFORM_OWNER", "STUDIO_OPERATOR"]);
  if (auth.error) return auth.error;

  const store = await readLocalStore();
  const pricing = await readPlatformSetting<PricingModel>(PLATFORM_KEYS.resellerPricing, DEFAULT_PRICING);

  const today = todayIso();
  const customers = isDbDisabledMode()
    ? store.customers
    : await prisma.customer.findMany({
        where: { notes: { contains: '"isSaaS"' } },
        select: { id: true, fullName: true, notes: true },
      });

  const rows = customers
    .filter((c) => isTenantNotes(c.notes))
    .map((c) => {
      const meta = readTenantMeta(c.notes);
      const open = openCharges(meta.billingLedger, today).map((e) => ({ ...e, tenantId: c.id, tenantName: c.fullName }));
      const renewal = makeRenewalSuggestion({
        tenantName: c.fullName,
        plan: meta.plan,
        branchLimit: meta.branchLimit,
        licenseEnd: meta.licenseEnd,
        pricing,
      });
      return { id: c.id, name: c.fullName, meta, open, summary: summarizeLedger(meta.billingLedger), renewal };
    });

  const total = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + pick(r), 0);
  const allCharges = total((r) => r.summary.totalCharges);
  const allCollections = total((r) => r.summary.totalCollections);
  const allOverdue = total((r) => r.summary.overdueAmount);
  const percent = (part: number) => (allCharges > 0 ? Number(((part / allCharges) * 100).toFixed(2)) : 0);
  const kpis = {
    tenantCount: rows.length,
    totalCharges: allCharges,
    totalCollections: allCollections,
    collectionRatePct: percent(allCollections),
    openAmount: total((r) => r.summary.openAmount),
    overdueAmount: allOverdue,
    overdueRatePct: percent(allOverdue),
  };

  const open = rows.flatMap((r) => r.open).sort((a, b) => a.due.localeCompare(b.due));
  const dueBuckets = {
    overdue: open.filter((e) => e.overdue),
    dueIn7: open.filter((e) => e.daysToDue >= 0 && e.daysToDue <= 7),
    dueIn30: open.filter((e) => e.daysToDue > 7 && e.daysToDue <= 30),
    later: open.filter((e) => e.daysToDue > 30),
  };

  // Aboneliği olan firma kendiliğinden yenilenir; aday ve deneme için yenileme önerilmez.
  const renewable = rows.filter(
    (r) => r.meta.licenseEnd && !r.meta.isTrial && leadStage(r.meta) === "WON" && !isSubscriber(r.meta) && r.renewal.shouldSuggest,
  );
  const renewalSuggestions = renewable
    .map((r) => ({ tenantId: r.id, tenantName: r.name, plan: r.meta.plan, licenseEnd: r.meta.licenseEnd, ...r.renewal }))
    .sort((a, b) => a.remainingDays - b.remainingDays);

  const riskTenants = rows
    .filter((r) => r.summary.overdueAmount > 0 || (renewable.includes(r) && r.renewal.remainingDays <= 15))
    .map((r) => ({
      tenantId: r.id,
      tenantName: r.name,
      overdueAmount: r.summary.overdueAmount,
      remainingDays: r.renewal.remainingDays,
      reason: r.summary.overdueAmount > 0 ? "Vadesi geçmiş borcu var" : "Lisansı bitmek üzere",
    }));

  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${today.slice(0, 7)}-01`, i - 5).slice(0, 7));
  const planNames = [...new Set(["Lite", "Service", "Pro", "Enterprise", ...rows.map((r) => r.meta.plan).filter(Boolean)])];
  const monthly = months.map((month) => ({
    month,
    charges: 0,
    collections: 0,
    byPlan: Object.fromEntries(planNames.map((p) => [p, 0])) as Record<string, number>,
  }));
  for (const r of rows) {
    for (const e of r.meta.billingLedger) {
      const row = monthly.find((m) => m.month === e.date.slice(0, 7));
      if (!row) continue;
      if (e.type === "COLLECTION") row.collections += e.amount;
      else {
        row.charges += e.amount;
        if (r.meta.plan) row.byPlan[r.meta.plan] += e.amount;
      }
    }
  }

  const auditLogs = isDbDisabledMode()
    ? (store.studioAuditLogs || []).slice(0, 40)
    : (await prisma.studioAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 40 })).map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      }));

  const pricingHistory = isDbDisabledMode()
    ? store.resellerPricingHistory || []
    : await readPlatformSetting<any[]>(PLATFORM_KEYS.resellerPricingHistory, []);

  const payload = {
    asOf: new Date().toISOString(),
    kpis,
    dueBuckets,
    riskTenants,
    renewalSuggestions,
    monthly,
    pricingHistory: pricingHistory.slice(0, 20),
    auditLogs,
  };

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format");
  if (format === "csv" || format === "pdf") {
    const type = searchParams.get("type") === "due" ? "due" : searchParams.get("type") === "renewal" ? "renewal" : "monthly";
    const table = buildTable(type, payload);
    const fileName = `studio-${type}-${today}.${format}`;
    const body = format === "csv" ? toCsv(table) : await toPdf(table, today);
    return new NextResponse(body as BodyInit, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  }

  return NextResponse.json(payload);
}

type Table = { title: string; head: string[]; rows: Array<Array<string | number>>; quoted: number[] };

function buildTable(
  type: "due" | "renewal" | "monthly",
  data: { dueBuckets: Record<string, any[]>; renewalSuggestions: any[]; monthly: any[] },
): Table {
  if (type === "due") {
    const labels: Record<string, string> = {
      overdue: "Vadesi geçti",
      dueIn7: "7 gün içinde",
      dueIn30: "30 gün içinde",
      later: "30 günden sonra",
    };
    return {
      title: "Alacaklar",
      head: ["Durum", "Firma", "Tür", "Açıklama", "Son ödeme", "Kalan tutar"],
      rows: Object.entries(data.dueBuckets).flatMap(([bucket, entries]) =>
        entries.map((e) => [labels[bucket], e.tenantName, LEDGER_CATEGORY_LABEL[e.category] ?? e.category, e.description, e.due, e.remaining]),
      ),
      quoted: [1, 3],
    };
  }
  if (type === "renewal") {
    return {
      title: "Yenilemeler",
      head: ["Firma", "Plan", "Lisans bitişi", "Kalan gün", "Önerilen tutar"],
      rows: data.renewalSuggestions.map((r) => [r.tenantName, r.plan, r.licenseEnd, r.remainingDays, r.suggestedAmount]),
      quoted: [0],
    };
  }
  return {
    title: "Aylık gelir",
    head: ["Ay", "Borç", "Tahsilat"],
    rows: data.monthly.map((m) => [m.month, m.charges, m.collections]),
    quoted: [],
  };
}

/** Excel'in Türkçe ayarı noktalı virgül ve BOM bekler. Formül gibi başlayan metin etkisizleştirilir. */
function toCsv(table: Table): string {
  const cell = (value: string | number, index: number) => {
    if (!table.quoted.includes(index)) return String(value);
    const safe = /^[=+\-@\t\r]/.test(String(value)) ? `'${value}` : String(value);
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return "\ufeff" + [table.head.join(";"), ...table.rows.map((r) => r.map(cell).join(";"))].join("\r\n");
}

/** PDF'in yerleşik yazı tipinde ş, ğ, ı, İ yok; bu harfler en yakın karşılığıyla basılır. */
function toPdf(table: Table, today: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);

    const width = (doc.page.width - 72) / table.head.length;
    const line = (cells: Array<string | number>, font: string) => {
      doc.font(font).fontSize(9);
      const height = Math.max(...cells.map((c) => doc.heightOfString(pdfText(c), { width: width - 8 })));
      if (doc.y + height > doc.page.height - 50) doc.addPage();
      const y = doc.y;
      cells.forEach((c, i) => doc.text(pdfText(c), 36 + i * width, y, { width: width - 8, align: typeof c === "number" ? "right" : "left" }));
      doc.x = 36;
      doc.y = y + height + 6;
    };

    doc.font("Helvetica-Bold").fontSize(16).text(pdfText(`VibeGSM ${table.title}`));
    doc.font("Helvetica").fontSize(10).text(pdfText(formatDate(today)));
    doc.moveDown();
    line(table.head, "Helvetica-Bold");
    if (!table.rows.length) line(["Kayıt yok"], "Helvetica");
    for (const row of table.rows) line(row, "Helvetica");
    doc.end();
  });
}
