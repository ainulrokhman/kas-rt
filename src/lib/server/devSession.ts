/**
 * Sesi dev lihat-saja.
 * Kode dev hanya ada di variabel lingkungan server DEV_ACCESS_CODE.
 * Cookie sesi berisi waktu kedaluwarsa + tanda tangan HMAC-SHA256 dari
 * kode itu, jadi cookie tidak bisa dipalsukan tanpa tahu kodenya.
 * Memakai Web Crypto supaya jalan di middleware (edge) dan API route.
 */
export const DEV_SESSION_COOKIE = "kas-rt-dev-session";
export const DEV_SESSION_MAX_AGE = 8 * 60 * 60; // 8 jam

async function sign(payload: string, code: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(code),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Perbandingan tahan timing attack untuk string sama panjang. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createDevSessionValue(
  code: string,
  now: number = Date.now()
): Promise<string> {
  const expiresAt = now + DEV_SESSION_MAX_AGE * 1000;
  const payload = String(expiresAt);
  return `${payload}.${await sign(payload, code)}`;
}

export async function verifyDevSessionValue(
  value: string | undefined,
  code: string | undefined,
  now: number = Date.now()
): Promise<boolean> {
  if (!value || !code) return false;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return false;
  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  const expected = await sign(payload, code);
  return timingSafeEqual(signature, expected);
}

/** Perbandingan kode dev tahan timing attack. */
export function isValidDevCode(input: string, code: string | undefined): boolean {
  if (!code) return false;
  return timingSafeEqual(input, code);
}
