// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * Signed, expiring tokens the broker gives out and later reads back: transfer
 * links (transfer.ts) and the Google sign-in `state` (google-drive-connection.ts).
 * A token is its JSON payload plus an HMAC of it, keyed with the service-role
 * key, which only the server has. Each names its purpose, so a token made for
 * one use can't be passed off as another.
 */

/** Signs `payload` for `purpose`, valid for `seconds`. */
export async function signToken(
  purpose: string,
  payload: object,
  seconds: number,
): Promise<string> {
  const body = base64url(
    new TextEncoder().encode(
      JSON.stringify({
        ...payload,
        purpose,
        expires: Date.now() + seconds * 1000,
      }),
    ),
  );
  return `${body}.${await signature(body)}`;
}

/** The payload of a token made for `purpose`, or null if forged or expired. */
export async function readToken<T>(
  purpose: string,
  token: string,
): Promise<T | null> {
  const [body, given] = token.split(".");
  if (!body || !given || !sameText(given, await signature(body))) return null;
  const payload = JSON.parse(new TextDecoder().decode(fromBase64url(body)));
  if (payload.purpose !== purpose || !(payload.expires > Date.now())) {
    return null;
  }
  return payload as T;
}

async function signature(body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(body),
  );
  return base64url(new Uint8Array(mac));
}

/** Compares two strings in time that doesn't depend on where they differ. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return difference === 0;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}
