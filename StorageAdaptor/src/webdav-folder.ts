import {
  AuthType,
  createClient,
  type WebDAVClient,
  type WebDAVClientOptions,
} from "webdav";

/*
 * A WebDAV folder: the connection and file operations the storage broker's
 * WebDAV backend (supabase/functions/storage/backends/webdav.ts) uses. Written
 * by Delasie for the browser's WebDAVStorageAdaptor, and moved here
 * (2026-12-02) so the broker could use it. The browser adaptor was removed on
 * 2026-12-08, once the app saved only through the broker.
 *
 * It imports nothing else from this package, so the broker (Deno) can load it
 * on its own by its path, with `webdav` mapped in the broker's deno.json.
 */

/** Where the folder is. */
export interface WebDAVFolderConfig {
  endPoint: string;
  rootFolder: string;
  username?: string;
  password?: string;
}

/** Why a request failed, as shown to the user. */
export type WebDAVErrorStatus =
  | "authentication_failed"
  | "insufficient_permission"
  | "incorrect_configuration"
  | "connection_failed";

export class WebDAVFolder {
  readonly client: WebDAVClient;

  /** @throws if the client can't be created (e.g. a malformed end point). */
  constructor(private readonly config: WebDAVFolderConfig) {
    // The password is a storage broker secret, not in the public community config
    // (2026-12-02), so token auth (a URL returning a short-lived token) is no longer
    // needed to keep it private.
    // TODO: support token auth if a WebDAV server requires it.
    let connectionOptions: WebDAVClientOptions = { authType: AuthType.None };
    if (config.username && config.password) {
      connectionOptions = {
        authType: AuthType.Password,
        username: config.username,
        password: config.password,
      };
    }
    this.client = createClient(config.endPoint, {
      ...connectionOptions,
      headers: {
        "OCS-APIRequest": "true",
      },
    });
  }

  private normalizePath(path: string): string {
    return path.startsWith("/") ? path : `/${path}`;
  }

  /** Prefixes a path (relative to the root folder) with the configured root folder. */
  url(path: string): string {
    return `${this.normalizePath(this.config.rootFolder)}${this.normalizePath(path)}`;
  }

  /**
   * Checks that the server is reachable and creates the root folder if needed.
   * @throws on any failure; `statusForError()` says what it means.
   */
  async check(): Promise<void> {
    await this.client.getDirectoryContents("/");
    await this.createFolder("");
  }

  /**
   * Creates a folder (and any missing parents) if it doesn't exist yet.
   * @param path relative to the root folder
   */
  async createFolder(path: string): Promise<void> {
    const url = this.url(path);
    if (!(await this.client.exists(url))) {
      await this.client.createDirectory(url, { recursive: true });
    }
  }

  /**
   * Writes a file, replacing it. Throws if the server doesn't accept it.
   * @param path relative to the root folder; its folder must exist
   */
  async writeFile(
    path: string,
    data: ArrayBuffer | string,
    headers: Record<string, string> = {},
  ): Promise<void> {
    const saved = await this.client.putFileContents(this.url(path), data, {
      headers,
    });
    if (!saved) throw new Error(`Failed to save file ${path}`);
  }

  async exists(path: string): Promise<boolean> {
    return this.client.exists(this.url(path));
  }

  /**
   * The server's response for a file, to stream it on; null if it isn't there.
   * @param range a Range header to pass on (for seeking in audio), or null
   */
  async read(
    path: string,
    range: string | null = null,
  ): Promise<Response | null> {
    const response = await this.client.customRequest(this.url(path), {
      method: "GET",
      headers: range ? { Range: range } : {},
    });
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`${response.status}: couldn't read ${path}`);
    }
    // The library types its fetch Response separately; it's the standard one.
    return response as unknown as Response;
  }

  /** The names of the files and folders directly inside a folder. */
  async list(path: string): Promise<string[]> {
    const entries = await this.client.getDirectoryContents(this.url(path));
    return entries.map((entry) => entry.basename);
  }

  /** Deletes a file; a missing file is ignored. */
  async remove(path: string): Promise<void> {
    if (await this.exists(path)) {
      await this.client.deleteFile(this.url(path));
    }
  }
}

/** Maps a failed request to the error status shown to the user. */
export function statusForError(err: unknown): WebDAVErrorStatus {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("401")) return "authentication_failed";
  if (message.includes("403")) return "insufficient_permission";
  if (message.includes("404")) return "incorrect_configuration";
  // Network/CORS failures, 5xx responses, etc.
  return "connection_failed";
}
