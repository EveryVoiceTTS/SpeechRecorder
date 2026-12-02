// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * Transfer links: short-lived links back to the broker, for storage that can't
 * sign links of its own (WebDAV, and reading from Google Drive). The browser
 * sends or fetches the bytes through the broker, which passes them on with the
 * storage credentials it holds.
 *
 * A link carries the path, the method and an expiry, signed with an HMAC, so
 * it can't be changed or used after it expires. The signing key is the
 * service-role key, which only the server has.
 *
 * TODO: check how large a request body Edge Functions accept, with a long clip.
 */

/** Storage the broker passes bytes through for. */
export interface PassThrough {
  /** The file, or null if it isn't there; `range` is the browser's Range header. */
  read(path: string, range: string | null): Promise<Response | null>;
  write(path: string, body: ArrayBuffer, contentType: string): Promise<void>;
}

interface TransferGrant {
  path: string;
  method: "GET" | "PUT";
  /** Expiry, in milliseconds since 1970. */
  expires: number;
  /** For GET: save under this name. */
  downloadName?: string;
}

export function isPassThrough(storage: object): storage is PassThrough {
  return "read" in storage && "write" in storage;
}

/** A link to this function that allows one method on one path, for `seconds`. */
export async function transferLink(
  path: string,
  method: "GET" | "PUT",
  seconds: number,
  downloadName?: string,
): Promise<string> {
  const grant: TransferGrant = {
    path,
    method,
    expires: Date.now() + seconds * 1000,
    ...(downloadName ? { downloadName } : {}),
  };
  const payload = base64url(new TextEncoder().encode(JSON.stringify(grant)));
  const token = `${payload}.${await signature(payload)}`;
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/storage?transfer=${token}`;
}

/** The grant in a transfer token, or null if it's forged or expired. */
export async function readTransferToken(
  token: string,
): Promise<TransferGrant | null> {
  const [payload, given] = token.split(".");
  if (!payload || !given || !sameText(given, await signature(payload))) {
    return null;
  }
  const grant = JSON.parse(
    new TextDecoder().decode(fromBase64url(payload)),
  ) as TransferGrant;
  return grant.expires > Date.now() ? grant : null;
}

/** Handles a request to a transfer link. */
export async function handleTransfer(
  request: Request,
  storage: object,
  token: string,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const grant = await readTransferToken(token);
  if (!grant || grant.method !== request.method) {
    return new Response("This link has expired or isn't valid.", {
      status: 403,
      headers: corsHeaders,
    });
  }
  if (!isPassThrough(storage)) {
    return new Response("This storage doesn't use transfer links.", {
      status: 400,
      headers: corsHeaders,
    });
  }

  if (grant.method === "PUT") {
    await storage.write(
      grant.path,
      await request.arrayBuffer(),
      request.headers.get("content-type") ?? "application/octet-stream",
    );
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const file = await storage.read(grant.path, request.headers.get("range"));
  if (!file) {
    return new Response("Not found.", { status: 404, headers: corsHeaders });
  }
  // Pass on what lets the browser seek (ranges) and save the file.
  const headers = new Headers(corsHeaders);
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    const value = file.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (grant.downloadName) {
    headers.set(
      "content-disposition",
      `attachment; filename="${grant.downloadName}"`,
    );
  }
  return new Response(file.body, { status: file.status, headers });
}

async function signature(payload: string): Promise<string> {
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
    new TextEncoder().encode(payload),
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
