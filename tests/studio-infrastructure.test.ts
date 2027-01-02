import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireRole = vi.fn();
vi.mock("@/lib/auth", () => ({ requireRole: (...args: any[]) => mockRequireRole(...args) }));
vi.mock("@/lib/runtime-mode", () => ({ isDbDisabledMode: () => false }));
const mockQuery = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: (...args: any[]) => mockQuery(...args) } }));

const load = async () => (await import("../app/api/studio/infrastructure/route")).GET();

describe("studio/infrastructure route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    mockRequireRole.mockReturnValue({ error: null, user: { role: "PLATFORM_OWNER" } });
  });

  it("rejects unauthorized roles via requireRole", async () => {
    mockRequireRole.mockReturnValue({ error: { status: 403 } });
    expect((await load()).status).toBe(403);
  });

  it("measures the database and reports which services are configured, without leaking their values", async () => {
    vi.stubEnv("MAILTRAP_API_TOKEN", "gizli-deger");
    vi.stubEnv("POLAR_ACCESS_TOKEN", "");
    mockQuery.mockResolvedValue([{ ok: 1 }]);
    const body = await (await load()).json();
    const byKey = Object.fromEntries(body.checks.map((c: any) => [c.key, c]));
    expect(byKey.database.ok).toBe(true);
    expect(byKey.mail.ok).toBe(true);
    expect(byKey.payments.ok).toBe(false);
    expect(JSON.stringify(body)).not.toContain("gizli-deger");
  });

  it("shows a broken database as broken instead of falling back to sample numbers", async () => {
    mockQuery.mockRejectedValue(new Error("down"));
    const body = await (await load()).json();
    expect(body.checks.find((c: any) => c.key === "database").ok).toBe(false);
  });
});
