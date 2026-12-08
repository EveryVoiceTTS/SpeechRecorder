// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * Transfer links: short-lived links back to the broker, for storage that can't
 * sign links of its own (WebDAV, and reading from Google Drive). The browser
 * sends or fetches the bytes through the broker, which passes them on with the
 * storage credentials it holds.
 *
 * A link carries the path, the method and an expiry, signed (signed.ts), so it
 * can't be changed or used after it expires.
 *
 * Bodies are small: clips are at most 30 s (about 5.8 MB at 96 kHz), and the
 * broker read 10 MB bodies without trouble (checked 2026-12-08).
 */

import { readToken, signToken } from "./signed.ts";

/** Storage the broker passes bytes through for. */
export interface PassThrough {
  /** The file, or null if it isn't there; `range` is the browser's Range header. */
  read(path: string, range: string | null): Promise<Response | null>;
  write(path: string, body: ArrayBuffer, contentType: string): Promise<void>;
}

interface TransferGrant {
  path: string;
  method: "GET" | "PUT";
  /** For GET: save under this name. */
  downloadName?: string;
}

const PURPOSE = "transfer";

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
    ...(downloadName ? { downloadName } : {}),
  };
  const token = await signToken(PURPOSE, grant, seconds);
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/storage?transfer=${token}`;
}

/** The grant in a transfer token, or null if it's forged or expired. */
export function readTransferToken(
  token: string,
): Promise<TransferGrant | null> {
  return readToken<TransferGrant>(PURPOSE, token);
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
