// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.3";

import { joinPath, type StorageBackend, type UploadTarget } from "./backend.ts";

/** How many paths to sign in one request. */
const SIGN_BATCH = 1000;

/**
 * Supabase Storage, in the project the broker runs in (`STORAGE_BACKEND=supabase`).
 * Uses the service-role client, and Supabase's own signed links.
 */
export class SupabaseBackend implements StorageBackend {
  constructor(
    private readonly admin: SupabaseClient,
    private readonly bucket: string,
    private readonly root: string,
  ) {}

  private get files() {
    return this.admin.storage.from(this.bucket);
  }

  private full(path: string): string {
    return joinPath(this.root, path);
  }

  async writeText(path: string, content: string, contentType: string) {
    const { error } = await this.files.upload(this.full(path), content, {
      contentType,
      upsert: true,
    });
    if (error) throw error;
  }

  async uploadTarget(path: string, contentType: string): Promise<UploadTarget> {
    const { data, error } = await this.files.createSignedUploadUrl(
      this.full(path),
      { upsert: true },
    );
    if (error) throw error;
    return {
      method: "PUT",
      url: data.signedUrl,
      headers: { "content-type": contentType },
    };
  }

  async readLink(path: string, seconds: number, downloadName?: string) {
    const { data, error } = await this.files.createSignedUrl(
      this.full(path),
      seconds,
      downloadName ? { download: downloadName } : undefined,
    );
    // Signing fails when the file doesn't exist.
    return error ? null : data.signedUrl;
  }

  async readLinks(paths: string[], seconds: number) {
    const links = new Map<string, string>();
    for (let i = 0; i < paths.length; i += SIGN_BATCH) {
      const batch = paths.slice(i, i + SIGN_BATCH);
      const byFullPath = new Map(batch.map((path) => [this.full(path), path]));
      const { data, error } = await this.files.createSignedUrls(
        [...byFullPath.keys()],
        seconds,
      );
      if (error) throw error;
      for (const link of data) {
        const path = link.path ? byFullPath.get(link.path) : undefined;
        // A missing file comes back with its own error and no link.
        if (path && link.signedUrl && !link.error)
          links.set(path, link.signedUrl);
      }
    }
    return links;
  }

  async list(folder: string) {
    // Every page (2026-12-08: only the first 1,000 entries were read).
    const pageSize = 1000;
    const names: string[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await this.files.list(this.full(folder), {
        limit: pageSize,
        offset,
      });
      if (error) throw error;
      names.push(...(data ?? []).map((entry) => entry.name));
      if ((data ?? []).length < pageSize) return names;
    }
  }

  async remove(paths: string[]) {
    if (paths.length === 0) return;
    const { error } = await this.files.remove(paths.map((p) => this.full(p)));
    if (error) throw error;
  }

  async health() {
    const { error } = await this.admin.storage.getBucket(this.bucket);
    return error
      ? { ok: false, message: `bucket "${this.bucket}" isn't reachable` }
      : { ok: true };
  }
}
