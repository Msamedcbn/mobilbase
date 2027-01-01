const HOUR_MS = 60 * 60 * 1000;

/** İşlem yapılmadan geçebilecek süre. */
export const SESSION_IDLE_MS = 8 * HOUR_MS;
/** Kullanılsa bile ilk girişten sonra yeniden şifre istenen üst sınır. */
export const SESSION_MAX_MS = 7 * 24 * HOUR_MS;
/** Çerez her istekte değil, en fazla saatte bir yenilenir. */
const RENEW_BELOW_MS = SESSION_IDLE_MS - HOUR_MS;

/** Middleware'in oturum yüzünden reddettiği API yanıtlarındaki işaret: "expired" | "wrong-account". */
export const SESSION_STATE_HEADER = "x-session-state";

type Renewable = { expiresAt?: number; startedAt?: number };

/** Oturum uzatılmalıysa yeni süreleri, gerek yoksa null döner. Süreyi asla kısaltmaz. */
export function renewSession(session: Renewable, now = Date.now()): { startedAt: number; expiresAt: number } | null {
  if (!session.expiresAt || session.expiresAt <= now) return null;
  if (session.expiresAt - now > RENEW_BELOW_MS) return null;

  const startedAt = session.startedAt ?? session.expiresAt - SESSION_IDLE_MS;
  const expiresAt = Math.min(now + SESSION_IDLE_MS, startedAt + SESSION_MAX_MS);
  return expiresAt > session.expiresAt ? { startedAt, expiresAt } : null;
}
