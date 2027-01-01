import { beforeAll, describe, expect, it } from "vitest";
import { SESSION_IDLE_MS, SESSION_MAX_MS, renewSession } from "../lib/session-policy";
import { signSessionTokenEdge, verifySessionTokenEdge } from "../lib/session-edge";
import { verifySignedSessionToken } from "../lib/session";

const HOUR = 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

describe("session renewal", () => {
  it("extends an active session and keeps its original start", () => {
    const expiresAt = NOW + 2 * HOUR;
    expect(renewSession({ expiresAt }, NOW)).toEqual({ startedAt: expiresAt - SESSION_IDLE_MS, expiresAt: NOW + SESSION_IDLE_MS });
  });

  it("does not rewrite the cookie on every request", () => {
    expect(renewSession({ expiresAt: NOW + SESSION_IDLE_MS - 10 * 60_000 }, NOW)).toBeNull();
  });

  it("never shortens a longer session such as a trial", () => {
    expect(renewSession({ expiresAt: NOW + 7 * 24 * HOUR }, NOW)).toBeNull();
  });

  it("never revives an expired session", () => {
    expect(renewSession({ expiresAt: NOW - 1 }, NOW)).toBeNull();
  });

  it("stops at the absolute limit", () => {
    const startedAt = NOW - SESSION_MAX_MS + 3 * HOUR;
    expect(renewSession({ startedAt, expiresAt: NOW + HOUR }, NOW)?.expiresAt).toBe(startedAt + SESSION_MAX_MS);
    expect(renewSession({ startedAt, expiresAt: startedAt + SESSION_MAX_MS }, NOW)).toBeNull();
  });
});

describe("edge-signed session token", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-secret-for-renewal";
  });

  it("is accepted by both verifiers and keeps Turkish characters", async () => {
    const token = await signSessionTokenEdge({ userId: "u1", fullName: "Çağrı Şığ", role: "ADMIN", expiresAt: Date.now() + HOUR });
    expect(verifySignedSessionToken(token)?.fullName).toBe("Çağrı Şığ");
    expect((await verifySessionTokenEdge(token))?.userId).toBe("u1");
  });
});
