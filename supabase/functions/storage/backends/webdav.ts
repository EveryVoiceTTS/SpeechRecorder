// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import {
  statusForError,
  WebDAVFolder,
} from "../../../../StorageAdaptor/src/webdav-folder.ts";
import {
  joinPath,
  requiredSecret,
  type StorageBackend,
  type UploadTarget,
} from "./backend.ts";
import { type PassThrough, transferLink } from "./transfer.ts";

const UPLOAD_LINK_SECONDS = 600;

/**
 * A WebDAV server (`STORAGE_BACKEND=webdav`), e.g. Nextcloud or ownCloud. It
 * uses WebDAVFolder from the StorageAdaptor package, the same code as the
 * browser's WebDAVStorageAdaptor.
 *
 * WebDAV has no signed links, so the browser sends and fetches audio through
 * the broker (transfer links, see transfer.ts). That also means the server
 * needn't allow requests from the app's address (CORS).
 *
 * Function secrets: WEBDAV_URL (the server's WebDAV address), WEBDAV_USERNAME,
 * WEBDAV_PASSWORD (an app password, where the server has them), and
 * STORAGE_PREFIX: the community's folder on the server.
 *
 * TODO: try it against a live server; so far it's only been unit tested.
 */
export class WebDAVBackend implements StorageBackend, PassThrough {
  private readonly folder: WebDAVFolder;

  constructor(root: string) {
    this.folder = new WebDAVFolder({
      endPoint: requiredSecret("WEBDAV_URL"),
      rootFolder: root,
      username: requiredSecret("WEBDAV_USERNAME"),
      password: requiredSecret("WEBDAV_PASSWORD"),
    });
  }

  async writeText(path: string, content: string, contentType: string) {
    await this.folder.createFolder(parentOf(path));
    await this.folder.writeFile(path, content, { "content-type": contentType });
  }

  async uploadTarget(path: string, contentType: string): Promise<UploadTarget> {
    return {
      method: "PUT",
      url: await transferLink(path, "PUT", UPLOAD_LINK_SECONDS),
      headers: { "content-type": contentType },
    };
  }

  async readLink(path: string, seconds: number, downloadName?: string) {
    if (!(await this.folder.exists(path))) return null;
    return transferLink(path, "GET", seconds, downloadName);
  }

  async readLinks(paths: string[], seconds: number) {
    const links = new Map<string, string>();
    for (const path of paths) {
      links.set(path, await transferLink(path, "GET", seconds));
    }
    return links;
  }

  list(folder: string) {
    return this.folder.list(folder);
  }

  async remove(paths: string[]) {
    for (const path of paths) await this.folder.remove(path);
  }

  async health() {
    try {
      await this.folder.check();
      return { ok: true };
    } catch (error) {
      console.error(error);
      return { ok: false, message: statusForError(error).replaceAll("_", " ") };
    }
  }

  read(path: string, range: string | null) {
    return this.folder.read(path, range);
  }

  async write(path: string, body: ArrayBuffer, contentType: string) {
    await this.folder.createFolder(parentOf(path));
    await this.folder.writeFile(path, body, { "content-type": contentType });
  }
}

function parentOf(path: string): string {
  return joinPath(path).split("/").slice(0, -1).join("/");
}
