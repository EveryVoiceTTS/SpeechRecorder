// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import { FetchHttpHandler } from "@smithy/fetch-http-handler";

import {
  newS3Client,
  S3Folder,
} from "../../../../StorageAdaptor/src/s3-folder.ts";
import {
  requiredSecret,
  type StorageBackend,
  type UploadTarget,
} from "./backend.ts";

const UPLOAD_LINK_SECONDS = 600;

/**
 * Any S3-compatible storage (`STORAGE_BACKEND=s3`): AWS S3, or e.g. Supabase
 * Storage's own S3 endpoint, MinIO, Backblaze B2 or Cloudflare R2. It uses
 * S3Folder from the StorageAdaptor package, the S3 code from the former
 * browser adaptor (2026-12-02: it used its own aws4fetch code before). The
 * browser uploads and reads through presigned links, so audio never passes
 * through the broker.
 *
 * Function secrets:
 * - S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY;
 * - S3_ENDPOINT (optional): e.g. `https://<ref>.storage.supabase.co/storage/v1/s3`.
 *   Without it, AWS S3 in S3_REGION is used.
 * - STORAGE_BUCKET and STORAGE_PREFIX, as for every backend. S3Folder replaces
 *   characters S3 keys and zips don't like in the prefix with `_`.
 *
 * Requests use path-style addresses (`<endpoint>/<bucket>/<key>`), which every
 * S3-compatible service accepts.
 *
 * The bucket must allow the app's address to PUT and GET (a CORS rule), or the
 * browser can't use the links. Supabase's S3 endpoint already does.
 */
export class S3Backend implements StorageBackend {
  private readonly folder: S3Folder;

  constructor(bucket: string, root: string) {
    const client = newS3Client({
      region: requiredSecret("S3_REGION"),
      endpoint: Deno.env.get("S3_ENDPOINT"),
      accessKeyId: requiredSecret("S3_ACCESS_KEY_ID"),
      secretAccessKey: requiredSecret("S3_SECRET_ACCESS_KEY"),
      forcePathStyle: true,
      // Send requests with fetch (2026-12-08). With the SDK's default, Node's
      // http module as Supabase's runtime emulates it, a HEAD reply (no body)
      // could throw "unexpected end of file" outside any await, crashing the
      // whole function: an export's links got a 503 with no reply.
      requestHandler: new FetchHttpHandler(),
    });
    this.folder = new S3Folder(client, bucket, root);
  }

  async writeText(path: string, content: string, contentType: string) {
    await this.folder.write(this.folder.key(path), content, contentType);
  }

  async uploadTarget(path: string, contentType: string): Promise<UploadTarget> {
    return {
      method: "PUT",
      url: await this.folder.uploadLink(path, contentType, UPLOAD_LINK_SECONDS),
      headers: { "content-type": contentType },
    };
  }

  async readLink(path: string, seconds: number, downloadName?: string) {
    // A presigned link doesn't check the file exists, so ask first.
    if (!(await this.folder.exists(path))) return null;
    return this.folder.readLink(path, seconds, downloadName);
  }

  async readLinks(paths: string[], seconds: number) {
    // No existence check here: one request per clip would be slow, and the
    // browser asks again through readLink when a link fails.
    const links = new Map<string, string>();
    for (const path of paths) {
      links.set(path, await this.folder.readLink(path, seconds));
    }
    return links;
  }

  list(folder: string) {
    return this.folder.list(folder);
  }

  async remove(paths: string[]) {
    for (const path of paths) await this.folder.remove(path);
  }

  health() {
    return this.folder.health();
  }
}
