// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.3";

import { GoogleDriveFolder } from "../../../../StorageAdaptor/src/google-drive-folder.ts";
import {
  BackendConfigError,
  type StorageBackend,
  type UploadTarget,
} from "./backend.ts";
import {
  driveAccessToken,
  driveConnection,
} from "./google-drive-connection.ts";
import { type PassThrough, transferLink } from "./transfer.ts";

/**
 * A coordinator's Google Drive (`STORAGE_BACKEND=drive`). It uses
 * GoogleDriveFolder from the StorageAdaptor package, the same Drive API code
 * as the browser's GoogleDriveStorageAdaptor, with the access token from the
 * connection a coordinator made on the Admin page (google-drive-connection.ts).
 *
 * - Uploads: the broker starts a resumable upload for each clip and gives the
 *   browser its session address, so audio goes straight to Google. The
 *   address works for that one file only, and needs no token.
 * - Reads (playback, zips): Drive has no expiring links, so they go through
 *   the broker (transfer links, see transfer.ts).
 *
 * The STORAGE_PREFIX secret names the folder created at the top of the
 * coordinator's Drive when they connect; every path is inside it.
 */
export class DriveBackend implements StorageBackend, PassThrough {
  private readonly folder = new GoogleDriveFolder();
  private connecting?: Promise<GoogleDriveFolder>;

  constructor(private readonly admin: SupabaseClient) {}

  /** The folder, connected with a current token (looked up once per request). */
  private ready(): Promise<GoogleDriveFolder> {
    this.connecting ??= (async () => {
      const connection = await driveConnection(this.admin);
      if (!connection) {
        throw new BackendConfigError(
          "Google Drive isn't connected yet. A coordinator connects it on the Admin page.",
        );
      }
      this.folder.connect(
        await driveAccessToken(connection),
        connection.root_folder_id,
      );
      return this.folder;
    })();
    return this.connecting;
  }

  async writeText(path: string, content: string, contentType: string) {
    await (
      await this.ready()
    ).writeAt(path, new Blob([content], { type: contentType }));
  }

  async uploadTarget(
    path: string,
    contentType: string,
    origin?: string | null,
  ): Promise<UploadTarget> {
    const folder = await this.ready();
    return {
      method: "PUT",
      url: await folder.startUpload(path, contentType, origin ?? null),
      headers: { "content-type": contentType },
    };
  }

  async readLink(path: string, seconds: number, downloadName?: string) {
    if (!(await (await this.ready()).fileIdAt(path))) return null;
    return transferLink(path, "GET", seconds, downloadName);
  }

  async readLinks(paths: string[], seconds: number) {
    const links = new Map<string, string>();
    for (const path of paths) {
      links.set(path, await transferLink(path, "GET", seconds));
    }
    return links;
  }

  async list(folder: string) {
    return (await this.ready()).listAt(folder);
  }

  async remove(paths: string[]) {
    const folder = await this.ready();
    for (const path of paths) await folder.deleteAt(path);
  }

  async health() {
    try {
      const folder = await this.ready();
      return (await folder.canEditRoot())
        ? { ok: true }
        : {
            ok: false,
            message: "the connected Google account can't change the folder",
          };
    } catch (error) {
      if (error instanceof BackendConfigError) {
        return { ok: false, message: error.message };
      }
      console.error(error);
      return { ok: false, message: "Google Drive couldn't be reached" };
    }
  }

  async read(path: string, range: string | null) {
    return (await this.ready()).readAt(path, range);
  }

  async write(path: string, body: ArrayBuffer, contentType: string) {
    await (
      await this.ready()
    ).writeAt(path, new Blob([body], { type: contentType }));
  }
}
