/**
 * Signs and verifies traffic between Convex and n8n.
 *
 * signature = hex(HMAC-SHA256(secret, `${timestamp}.${body}`))
 *
 * The timestamp is signed too, so an old request can't be replayed later
 * with a fresh one.
 */
export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
const MAX_AGE_SECONDS = 5 * 60;

const encoder = new TextEncoder();

function importKey(secret: string, usage: "sign" | "verify") {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

export async function sign(
  secret: string,
  timestamp: string,
  body: string,
): Promise<string> {
  const key = await importKey(secret, "sign");
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${body}`),
  );
  return [...new Uint8Array(mac)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function verify(
  secret: string,
  headers: Headers,
  body: string,
  nowMs: number = Date.now(),
): Promise<boolean> {
  const timestamp = headers.get(TIMESTAMP_HEADER) ?? "";
  const signature = headers.get(SIGNATURE_HEADER) ?? "";
  if (!/^\d{10}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) {
    return false;
  }
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) {
    return false;
  }
  const bytes = Uint8Array.from(signature.match(/../g)!, (hex) =>
    parseInt(hex, 16),
  );
  const key = await importKey(secret, "verify");
  // subtle.verify compares in constant time.
  return await crypto.subtle.verify(
    "HMAC",
    key,
    bytes,
    encoder.encode(`${timestamp}.${body}`),
  );
}

/** Error text from other systems can contain addresses. Don't store those. */
export function scrub(message: string): string {
  return message.replace(/[^\s"'<>@]+@[^\s"'<>@]+/g, "[email]").slice(0, 300);
}
