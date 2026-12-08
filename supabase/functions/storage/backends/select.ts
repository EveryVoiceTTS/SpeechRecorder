// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.3";

import {
  BackendConfigError,
  joinPath,
  requiredSecret,
  type StorageBackend,
} from "./backend.ts";
import { DriveBackend } from "./drive.ts";
import { S3Backend } from "./s3.ts";
import { SupabaseBackend } from "./supabase.ts";
import { WebDAVBackend } from "./webdav.ts";

/**
 * The storage the function secrets choose. STORAGE_BACKEND names the kind
 * (default `supabase`); STORAGE_PREFIX is the community's root folder in it.
 * Each backend's own secrets are listed in its file.
 */
export function backendFromSecrets(admin: SupabaseClient): StorageBackend {
  const kind = Deno.env.get("STORAGE_BACKEND") ?? "supabase";
  const root = joinPath(requiredSecret("STORAGE_PREFIX"));
  switch (kind) {
    case "supabase":
      return new SupabaseBackend(admin, requiredSecret("STORAGE_BUCKET"), root);
    case "s3":
      return new S3Backend(requiredSecret("STORAGE_BUCKET"), root);
    case "webdav":
      return new WebDAVBackend(root);
    case "drive":
      // The root folder is made in the coordinator's Drive when they connect.
      return new DriveBackend(admin);
    default:
      throw new BackendConfigError(
        `Storage backend "${kind}" isn't supported yet.`,
      );
  }
}
