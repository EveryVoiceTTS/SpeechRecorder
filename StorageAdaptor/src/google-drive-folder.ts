/*
 * A Google Drive folder: the Drive API calls that the browser's
 * GoogleDriveStorageAdaptor and the storage broker's Drive backend
 * (supabase/functions/storage/backends/drive.ts) share. Moved out of
 * GoogleDriveStorageAdaptor (2026-12-02), which now extends this class, so the
 * same code serves both. Whoever uses it supplies the access token: the
 * browser's sign-in, or the broker's stored connection.
 *
 * It imports nothing from this package, so the broker (Deno) can load it on
 * its own by its path.
 */

export const GOOGLE_DRIVE_API = "https://www.googleapis.com/drive/v3/files";
export type GoogleFolderMeta = {
  name: string;
  id: string;
  parents?: string[] | null;
};
export type GooglePermission = {
  role: string;
};

export type GoogleCreateMeta = {
  name: string;
  mimeType: string;
  parents?: string[];
};

export class GoogleDriveFolder {
  protected rootFolderId!: string;
  protected foldersMetaCache: GoogleFolderMeta[] = [];
  protected accessToken!: string;

  /**
   * @param printDebug optional flag to enter verbose mode
   */
  constructor(protected printDebug: boolean = false) {}

  protected fetchErrorMessage(response: Response): Error {
    return new Error(`${response.status}: ${response.statusText}`);
  }
  /**
   * Escapes a value for safe interpolation into a Drive `q` search string.
   * Per the Drive API query syntax, `\` and `'` must be backslash-escaped.
   */
  protected escapeQueryValue(value: string): string {
    return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }
  /**
   * verbose debug messages
   * @param message
   * @param param
   * @param params
   */
  protected debugLog(
    message: string,
    param: unknown = "",
    ...params: unknown[]
  ) {
    if (this.printDebug) console.log(`[DEBUG]${message}`, param, ...params);
  }

  protected driveGetRequestHead(): RequestInit {
    return {
      method: "GET",
      headers: { Authorization: `Bearer ${this.accessToken}` },
    };
  }

  protected async driveFilesList(query: string): Promise<GoogleFolderMeta[]> {
    // Every page of results (2026-12-08: only the first 100 were read).
    const files: GoogleFolderMeta[] = [];
    let pageToken: string | undefined;
    do {
      const url = new URL(GOOGLE_DRIVE_API);
      url.searchParams.set("q", query + " and trashed = false");
      url.searchParams.set("pageSize", "1000");
      url.searchParams.set(
        "fields",
        "nextPageToken, files(id, name, mimeType)",
      );
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const listResponse = await fetch(url, this.driveGetRequestHead());
      if (!listResponse.ok) throw this.fetchErrorMessage(listResponse);
      const list = await listResponse.json();
      files.push(...(list.files ?? []));
      pageToken = list.nextPageToken;
    } while (pageToken);
    return files;
  }

  protected async driveFileCreate(
    body: GoogleCreateMeta,
  ): Promise<GoogleFolderMeta> {
    this.debugLog("driveFileCreate", body);
    const createResponse = await fetch(`${GOOGLE_DRIVE_API}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!createResponse.ok) throw this.fetchErrorMessage(createResponse);

    return createResponse.json();
  }
  /**
   * get user permissions for the file/folder
   * @param fileId The unique Google Drive file identifier
   * @returns list of roles
   */
  protected async getPermissions(fileId: string): Promise<GooglePermission[]> {
    const permissionResponse = await fetch(
      `${GOOGLE_DRIVE_API}/${fileId}/permissions`,
      this.driveGetRequestHead(),
    );
    if (!permissionResponse.ok)
      throw this.fetchErrorMessage(permissionResponse);
    const permissions = await permissionResponse.json();
    return permissions?.permissions;
  }
  /**
   * Looks for owner or editor role for the file
   * @param fileId The unique Google Drive file identifier
   * @returns true user can edit the file
   */
  protected async canEditFile(fileId: string): Promise<boolean> {
    this.debugLog("checking permissions for the file", fileId);

    const findWriterPermission =
      (await this.getPermissions(fileId))?.filter(
        (permission) =>
          permission &&
          permission.role &&
          ["writer", "owner"].includes(permission.role),
      ) || [];

    return findWriterPermission.length > 0;
  }

  /**
   * Creates or retrieve a folder
   * @param name
   * @param parentId optional the unique Google drive identifier
   * @returns the folder meta
   */
  protected async getOrCreateFolder(
    name: string,
    parentId?: string,
  ): Promise<GoogleFolderMeta | null> {
    this.debugLog("getOrCreateFolder", name, parentId);

    //check for if folder exists in local cache
    const cache = this.foldersMetaCache.filter(
      (folder) =>
        folder.name === name && parentId && folder.parents?.includes(parentId),
    );
    if (cache.length === 1) {
      this.debugLog(name + " found in cache");
      return cache[0];
    }
    //check for if folder already exists in drive
    const query =
      `name = '${this.escapeQueryValue(name)}' and mimeType = 'application/vnd.google-apps.folder'` +
      (parentId ? ` and '${this.escapeQueryValue(parentId)}' in parents` : "");
    this.debugLog("init GoogleDriveStorageAdaptor.getOrCreateFolder", query);
    const find = await this.driveFilesList(query);
    this.debugLog(
      "init GoogleDriveStorageAdaptor.getOrCreatefolder query response",
      find,
    );
    // Drive allows several folders with one name (e.g. two uploads creating
    // it at once): use the first, instead of creating yet another.
    const found = find.find((folder) => folder.name === name && folder.id);
    if (found) {
      return {
        name: name,
        parents: found.parents,
        id: found.id,
      };
    }

    //create folder
    const response = await this.driveFileCreate({
      name: name,
      mimeType: "application/vnd.google-apps.folder",
      parents: parentId ? [parentId] : undefined,
    });
    this.debugLog(name + " folder create response", response);
    if (response.id) {
      const parents = parentId ? { parents: [parentId] } : {};
      //add to the cache
      this.foldersMetaCache.push({
        name: name,
        id: response.id,
        ...parents,
      });

      return { name: name, id: response.id, ...parents };
    }

    throw new Error("Failed to create folder");
  }

  /**
   * retrieves a file from the drive
   * @param name
   * @param parentId
   * @returns the file Promise<GoogleFolderMeta | null>
   */
  protected async driveGetFileMeta(
    name: string,
    parentId: string,
  ): Promise<GoogleFolderMeta | null> {
    const file = await this.driveFilesList(
      `name = '${this.escapeQueryValue(name)}' and '${this.escapeQueryValue(parentId)}' in parents and trashed = false`,
    );
    if (!file?.length || !file[0].id) return null;
    const response = await fetch(
      `${GOOGLE_DRIVE_API}/${file[0].id}`,
      this.driveGetRequestHead(),
    );
    if (!response.ok) throw this.fetchErrorMessage(response);
    return response.json();
  }
  /**
   * retrieves a file from the drive
   * @param fileId
   * @returns the file Promise<GoogleFolderMeta | null>
   */
  protected async driveGetFileData(fileId: string): Promise<Blob | null> {
    const response = await fetch(
      `${GOOGLE_DRIVE_API}/${fileId}?alt=media`,
      this.driveGetRequestHead(),
    );
    if (!response.ok) throw this.fetchErrorMessage(response);
    return response.blob();
  }
  /**
   * writes a file to the drive
   * @param name
   * @param mimeType
   * @param file Blob
   * @param parents list of the unique Google Drive file identifier
   * @returns The unique Google Drive file identifier
   */
  protected async writeFile(
    name: string,
    file: Blob,
    parents: string[],
  ): Promise<string> {
    this.debugLog("writeFile", name, file.type, parents.join(", "));

    const metadata = {
      name,
      mimeType: file.type,
      parents,
    };
    const fileRecord = await this.driveFileCreate(metadata);

    const fileId = fileRecord.id;
    try {
      await this.updateFile(fileId, file);
    } catch (error) {
      //cleanup by deleting the file meta
      const deleteResponse = await fetch(
        // Files are deleted at the API's files address, not the upload one.
        `${GOOGLE_DRIVE_API}/${fileId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${this.accessToken}` },
        },
      );
      if (deleteResponse.ok) this.debugLog("cleanup file meta deleted", fileId);
      else {
        const errorMsg = `${(error as Error).message}\n\nFAILED TO DELETE FILE META ${fileId} ${deleteResponse.status}: ${deleteResponse.statusText}`;

        throw new Error(errorMsg);
      }
      throw error;
    }

    this.debugLog("✅ writeFile ", name, fileRecord);
    return fileId || "";
  }

  /**
   * updates as existing file
   * @param fileId The unique Google Drive file identifier
   * @param mimeType
   * @param file Blob
   * @param parents list of the unique Google Drive folder identifier
   * @returns The unique Google Drive file identifier
   */
  protected async updateFile(fileId: string, file: Blob): Promise<string> {
    this.debugLog("updateFile", fileId, file.type);
    const metadata = {
      fileId,
    };
    const boundary = `-------------${Date.now()}`;
    const delimiter = "\r\n--" + boundary + "\r\n";
    const close_delim = "\r\n--" + boundary + "--";
    // The file's bytes go in as they are (2026-12-02: they used to be read
    // with FileReader and sent as base64, which only works in a browser and
    // is a third bigger).
    const multipartRequestBody = new Blob([
      delimiter,
      "Content-Type: application/json\r\n\r\n",
      JSON.stringify(metadata),
      delimiter,
      "Content-Type: " + file.type + "\r\n\r\n",
      file,
      close_delim,
    ]);

    const response = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=id`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-type": `multipart/related; boundary=${boundary}`,
        },
        body: await multipartRequestBody.arrayBuffer(),
      },
    );
    if (!response.ok) throw this.fetchErrorMessage(response);
    this.debugLog("✅ updateFile ", fileId);
    return fileId;
  }
  /**
   * Download a text file
   * @param fileId The unique Google Drive file identifier
   * @returns the content of the file a string
   */
  public async readTextFile(fileId: string): Promise<string> {
    // 1. Request the file content using alt: 'media'

    const response = await this.driveGetFileData(fileId);
    return response?.text() || "";
  }
  /**
   * Downloads and parses a JSON file from Google Drive by its unique File ID.
   * @param fileId The unique Google Drive file identifier
   * @returns the content of the file as JSON
   */
  public async readJsonFile<T>(fileId: string): Promise<T> {
    const text = await this.readTextFile(fileId);
    return JSON.parse(text) as T;
  }

  // --- Paths under the root folder, for the storage broker (added 2026-12-02) ---
  // The broker names files by path ("recordings/12/<clip id>.wav"); these turn
  // paths into Drive folders and files, using the methods above.

  /** Folder look-ups run one at a time, so parallel writes can't create a folder twice. */
  private folderQueue: Promise<unknown> = Promise.resolve();

  /** Uses this access token and root folder (the broker's stored connection). */
  connect(accessToken: string, rootFolderId: string): void {
    this.accessToken = accessToken;
    this.rootFolderId = rootFolderId;
  }

  /** Whether the connected account can still change the root folder. */
  canEditRoot(): Promise<boolean> {
    return this.canEditFile(this.rootFolderId);
  }

  /** Creates a folder in the top of the user's Drive; returns its id. */
  async createRootFolder(name: string): Promise<string> {
    const folder = await this.driveFileCreate({
      name,
      mimeType: "application/vnd.google-apps.folder",
    });
    return folder.id;
  }

  /** The id of the folder at `path` (e.g. "recordings/12"), created if needed. */
  async folderAt(path: string): Promise<string> {
    const lookup = this.folderQueue.then(async () => {
      let parentId = this.rootFolderId;
      for (const name of pathParts(path)) {
        const folder = await this.getOrCreateFolder(name, parentId);
        if (!folder) throw new Error(`Failed to create folder ${path}`);
        parentId = folder.id;
      }
      return parentId;
    });
    this.folderQueue = lookup.catch(() => undefined);
    return lookup;
  }

  /** The id of the file or folder at `path`, or null if it isn't there. */
  async fileIdAt(path: string): Promise<string | null> {
    let id: string | null = this.rootFolderId;
    for (const name of pathParts(path)) {
      id = await this.childId(name, id);
      if (!id) return null;
    }
    return id;
  }

  /** Writes a file at `path`, replacing it if it exists. */
  async writeAt(path: string, file: Blob): Promise<void> {
    const parts = pathParts(path);
    const name = parts.pop()!;
    const folderId = await this.folderAt(parts.join("/"));
    const existing = await this.childId(name, folderId);
    if (existing) {
      await this.updateFile(existing, file);
    } else {
      await this.writeFile(name, file, [folderId]);
    }
  }

  /**
   * The file's contents, to stream on; null if it isn't there.
   * @param range a Range header to pass on (for seeking in audio), or null
   */
  async readAt(path: string, range: string | null): Promise<Response | null> {
    const id = await this.fileIdAt(path);
    if (!id) return null;
    const response = await fetch(`${GOOGLE_DRIVE_API}/${id}?alt=media`, {
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        ...(range ? { Range: range } : {}),
      },
    });
    if (!response.ok) throw this.fetchErrorMessage(response);
    return response;
  }

  /** The names of the files and folders directly in the folder at `path`. */
  async listAt(path: string): Promise<string[]> {
    const id = await this.fileIdAt(path);
    if (!id) return [];
    const files = await this.driveFilesList(
      `'${this.escapeQueryValue(id)}' in parents`,
    );
    return files.map((file) => file.name);
  }

  /** Deletes the file at `path`; a missing file is ignored. */
  async deleteAt(path: string): Promise<void> {
    const id = await this.fileIdAt(path);
    if (!id) return;
    const response = await fetch(`${GOOGLE_DRIVE_API}/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    if (!response.ok && response.status !== 404) {
      throw this.fetchErrorMessage(response);
    }
  }

  /**
   * Starts a resumable upload to `path` and returns its session address. The
   * address needs no token: whoever has it can upload that one file, so the
   * broker hands it to the browser. `origin` is the app's address, which
   * Google needs to let the browser use it.
   */
  async startUpload(
    path: string,
    contentType: string,
    origin: string | null,
  ): Promise<string> {
    const parts = pathParts(path);
    const name = parts.pop()!;
    const folderId = await this.folderAt(parts.join("/"));
    const existing = await this.childId(name, folderId);
    const response = await fetch(
      existing
        ? `https://www.googleapis.com/upload/drive/v3/files/${existing}?uploadType=resumable`
        : "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable",
      {
        method: existing ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": contentType,
          ...(origin ? { Origin: origin } : {}),
        },
        body: JSON.stringify(
          existing ? {} : { name, mimeType: contentType, parents: [folderId] },
        ),
      },
    );
    const session = response.headers.get("location");
    if (!response.ok || !session) throw this.fetchErrorMessage(response);
    return session;
  }

  /** The id of the file or folder called `name` in a folder, or null. */
  private async childId(
    name: string,
    parentId: string,
  ): Promise<string | null> {
    const cached = this.foldersMetaCache.find(
      (folder) => folder.name === name && folder.parents?.includes(parentId),
    );
    if (cached) return cached.id;
    const files = await this.driveFilesList(
      `name = '${this.escapeQueryValue(name)}' and '${this.escapeQueryValue(parentId)}' in parents`,
    );
    return files.find((file) => file.name === name)?.id ?? null;
  }
}

/** "recordings/12/" as ["recordings", "12"]. */
function pathParts(path: string): string[] {
  return path.split("/").filter(Boolean);
}
