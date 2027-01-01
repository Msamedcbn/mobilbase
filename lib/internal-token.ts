/**
 * Middleware ile /api/internal/* arasındaki paylaşılan anahtar.
 *
 * INTERNAL_API_TOKEN tanımlı değilse oturum imzalama anahtarından türetilir.
 * Türetme tek yönlüdür, yani asıl anahtar istek başlığında dolaşmaz. Hem Edge
 * hem Node'da çalışması için Web Crypto kullanır.
 */
export async function getInternalToken(): Promise<string> {
  if (process.env.INTERNAL_API_TOKEN) return process.env.INTERNAL_API_TOKEN;
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return "";

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode("vibegsm-internal-api"));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}
