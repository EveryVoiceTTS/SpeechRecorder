// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import { AwsClient } from "npm:aws4fetch@1.0.20";

import {
  joinPath,
  requiredSecret,
  type StorageBackend,
  type UploadTarget,
} from "./backend.ts";

/**
 * Any S3-compatible storage (`STORAGE_BACKEND=s3`): AWS S3, or e.g. Supabase
 * Storage's own S3 endpoint, MinIO, Backblaze B2 or Cloudflare R2. The browser
 * uploads and reads through presigned links, so audio never passes through the
 * broker.
 *
 * Function secrets:
 * - S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY;
 * - S3_ENDPOINT (optional): e.g. `https://<ref>.storage.supabase.co/storage/v1/s3`.
 *   Without it, AWS S3 in S3_REGION is used.
 * - STORAGE_BUCKET and STORAGE_PREFIX, as for every backend.
 *
 * Requests use path-style addresses (`<endpoint>/<bucket>/<key>`), which every
 * S3-compatible service accepts.
 *
 * The bucket must allow the app's address to PUT and GET (a CORS rule), or the
 * browser can't use the links. Supabase's S3 endpoint already does.
 *
 * TODO: list folders with more than 1,000 entries (only snapshot clean-up lists).
 */
export class S3Backend implements StorageBackend {
  private readonly client: AwsClient;
  private readonly bucketUrl: string;

  constructor(
    private readonly bucket: string,
    private readonly root: string,
  ) {
    const region = requiredSecret("S3_REGION");
    this.client = new AwsClient({
      accessKeyId: requiredSecret("S3_ACCESS_KEY_ID"),
      secretAccessKey: requiredSecret("S3_SECRET_ACCESS_KEY"),
      region,
      service: "s3",
    });
    const endpoint =
      Deno.env.get("S3_ENDPOINT") ?? `https://s3.${region}.amazonaws.com`;
    this.bucketUrl = `${endpoint.replace(/\/+$/, "")}/${encodeURIComponent(bucket)}`;
  }

  /** The object's address; each path segment is encoded on its own. */
  private url(path: string): string {
    const key = joinPath(this.root, path)
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    return `${this.bucketUrl}/${key}`;
  }

  /** A presigned link: the signature goes in the query string. */
  private async presign(
    url: string,
    method: string,
    seconds: number,
  ): Promise<string> {
    const signed = new URL(url);
    signed.searchParams.set("X-Amz-Expires", String(seconds));
    const request = await this.client.sign(signed.toString(), {
      method,
      aws: { signQuery: true },
    });
    return request.url;
  }

  async writeText(path: string, content: string, contentType: string) {
    const response = await this.client.fetch(this.url(path), {
      method: "PUT",
      body: content,
      headers: { "content-type": contentType },
    });
    if (!response.ok) {
      throw new Error(`S3 write failed (${response.status}): ${path}`);
    }
  }

  async uploadTarget(path: string, contentType: string): Promise<UploadTarget> {
    return {
      method: "PUT",
      url: await this.presign(this.url(path), "PUT", 600),
      headers: { "content-type": contentType },
    };
  }

  async readLink(path: string, seconds: number, downloadName?: string) {
    // A presigned link doesn't check the file exists, so ask first.
    const head = await this.client.fetch(this.url(path), { method: "HEAD" });
    if (head.status === 404) return null;
    if (!head.ok) {
      throw new Error(`S3 check failed (${head.status}): ${path}`);
    }
    const url = new URL(this.url(path));
    if (downloadName) {
      url.searchParams.set(
        "response-content-disposition",
        `attachment; filename="${downloadName}"`,
      );
    }
    return this.presign(url.toString(), "GET", seconds);
  }

  async readLinks(paths: string[], seconds: number) {
    // No existence check here: one request per clip would be slow, and the
    // browser asks again through readLink when a link fails.
    const links = new Map<string, string>();
    for (const path of paths) {
      links.set(path, await this.presign(this.url(path), "GET", seconds));
    }
    return links;
  }

  async list(folder: string) {
    const url = new URL(this.bucketUrl);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("prefix", `${joinPath(this.root, folder)}/`);
    url.searchParams.set("delimiter", "/");
    const response = await this.client.fetch(url.toString());
    if (!response.ok) {
      throw new Error(`S3 list failed (${response.status}): ${folder}`);
    }
    return namesInListing(await response.text());
  }

  async remove(paths: string[]) {
    // One request per file keeps this simple; it only removes old snapshots,
    // a handful of files a day. (S3's bulk delete needs a checksum header.)
    for (const path of paths) {
      const response = await this.client.fetch(this.url(path), {
        method: "DELETE",
      });
      if (!response.ok && response.status !== 404) {
        throw new Error(`S3 delete failed (${response.status}): ${path}`);
      }
    }
  }

  async health() {
    const response = await this.client.fetch(this.bucketUrl, {
      method: "HEAD",
    });
    if (response.ok) return { ok: true };
    if (response.status === 404) {
      return { ok: false, message: `bucket "${this.bucket}" not found` };
    }
    return {
      ok: false,
      message:
        response.status === 400 ||
        response.status === 401 ||
        response.status === 403
          ? "authentication failed: check the access key, secret and region"
          : `the storage answered ${response.status}`,
    };
  }
}

/**
 * The names (last path segment) of the files and folders in a ListObjectsV2
 * reply, e.g. `<Key>root/metadata/a.json</Key>` gives `a.json`, and
 * `<Prefix>root/metadata/snapshot-2026-12-02/</Prefix>` gives the folder name.
 */
export function namesInListing(xml: string): string[] {
  const names: string[] = [];
  const pattern =
    /<CommonPrefixes>\s*<Prefix>([^<]*)<\/Prefix>|<Contents>[\s\S]*?<Key>([^<]*)<\/Key>/g;
  for (const match of xml.matchAll(pattern)) {
    const path = decodeXml(match[1] ?? match[2]).replace(/\/$/, "");
    names.push(path.slice(path.lastIndexOf("/") + 1));
  }
  return names;
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}
