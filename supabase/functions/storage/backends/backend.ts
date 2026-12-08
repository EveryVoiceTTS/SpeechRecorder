// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * Where the storage broker keeps recordings (decided 2026-12-02; see the
 * ADR-001 amendment). Each backend hides one kind of storage behind the same
 * few operations. Paths are relative to the community's root folder, e.g.
 * `recordings/12/<clip id>.wav`; the backend adds the root itself.
 *
 * The browser only ever gets links (`UploadTarget`, `readLink`): signed links
 * straight to the storage where it supports them (Supabase Storage, S3), or
 * links back to the broker, which passes the bytes through (see transfer.ts).
 */

/** Where and how the browser sends one file's bytes. */
export interface UploadTarget {
  method: string;
  url: string;
  headers: Record<string, string>;
}

export interface StorageBackend {
  /** Writes a small text file (metadata, READMEs, exports), replacing it. */
  writeText(path: string, content: string, contentType: string): Promise<void>;

  /**
   * A short-lived link the browser can upload one file to. `origin` is the
   * app's address (the request's Origin header), for storage that must be
   * told which site will use the link (Google Drive).
   */
  uploadTarget(
    path: string,
    contentType: string,
    origin?: string | null,
  ): Promise<UploadTarget>;

  /**
   * A short-lived link to read one file, or null if it isn't there.
   * `downloadName` asks the browser to save it under that name, where the
   * storage supports it.
   */
  readLink(
    path: string,
    seconds: number,
    downloadName?: string,
  ): Promise<string | null>;

  /**
   * Links to read many files (for a zip). Unlike `readLink`, it may skip
   * checking that each file exists: the browser asks again through `readLink`
   * when a link fails, and that check finds missing audio.
   */
  readLinks(paths: string[], seconds: number): Promise<Map<string, string>>;

  /** The names of the files and folders directly inside a folder. */
  list(folder: string): Promise<string[]>;

  /** Deletes files. Missing files are ignored. */
  remove(paths: string[]): Promise<void>;

  /** Whether the storage can be reached with the broker's credentials. */
  health(): Promise<{ ok: boolean; message?: string }>;
}

/** The storage isn't configured properly; the message names what to fix. */
export class BackendConfigError extends Error {}

/** A required function secret, or a BackendConfigError naming it. */
export function requiredSecret(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new BackendConfigError(
      `The storage broker needs the ${name} secret.`,
    );
  }
  return value;
}

/** Joins path parts, dropping empty ones and stray slashes. */
export function joinPath(...parts: string[]): string {
  return parts
    .map((part) => part.replace(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/");
}
