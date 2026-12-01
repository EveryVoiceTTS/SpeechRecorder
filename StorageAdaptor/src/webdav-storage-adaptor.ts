import {
  type ClipRecord,
  type HealthStatus,
  type StorageAdaptor,
  type AudioMetadata,
  type StorageAdaptorStatus,
  speakerMetadataFilename,
  toAudioMetadata,
} from "./types";
import { MAIN_FOLDERS } from "./types";
import type { WebDAVConfig } from "./config";
import {
  createClient,
  WebDAVClient,
  AuthType,
  WebDAVClientOptions,
} from "webdav";

/** Statuses that mean the adaptor can't save until the connection is re-checked. */
const ERROR_STATUSES: StorageAdaptorStatus[] = [
  "incorrect_configuration",
  "insufficient_permission",
  "authentication_failed",
  "connection_failed",
];

/**
 * This is instance of the Storage Adaptor for WebDAV backend
 * for this client to successfully connect to your server,
 * your server must have the following header values in each response
 *
 * Access-Control-Allow-Origin "APP_URL" P.S "*" is not acceptable
 *
 * Access-Control-Allow-Credentials "true"
 *
 * Access-Control-Allow-Methods "GET, POST, OPTIONS, PUT, DELETE, MKCOL, PROPFIND, LOCK, UNLOCK"
 *
 * Access-Control-Allow-Headers "Authorization, Content-Type, OCS-APIRequest, X-Requested-With, If, If-Match, If-None-Match, Depth, Lock-Token, Timeout"
 *
 * Files are laid out like the other adaptors:
 * - audio: {root_folder}/recordings/{prompt_id}/{clip_id}.wav
 * - metadata: {root_folder}/metadata/clips-{speaker_id}.json
 */
export class WebDAVStorageAdaptor implements StorageAdaptor {
  // Stays undefined if createClient() throws; the status is then "authentication_failed"
  // and every public method reports that error without touching the client.
  private client?: WebDAVClient;
  private status: StorageAdaptorStatus = "initializing";
  /** The most recent connection check. It never rejects: failures set `status` instead. */
  private connectionCheck: Promise<void> = Promise.resolve();
  /** Metadata updates run one at a time, so two saves can't overwrite each other's entries. */
  private metadataQueue: Promise<unknown> = Promise.resolve();

  /**
   * @param config WebDAV connection config.
   * @param printDebug log every request step to the console.
   */
  constructor(
    private readonly config: WebDAVConfig,
    private readonly printDebug = false,
  ) {
    // TODO: support token auth (a token generator URL that returns a short-lived token),
    // so communities don't have to put a password in the public community config.
    let connectionOptions: WebDAVClientOptions = { authType: AuthType.None };
    if (config.username && config.password) {
      connectionOptions = {
        authType: AuthType.Password,
        username: config.username,
        password: config.password,
      };
    }

    this.status = "authenticating";
    try {
      this.client = createClient(config.endPoint, {
        ...connectionOptions,
        headers: {
          "OCS-APIRequest": "true",
        },
      });
    } catch (err) {
      this.status = "authentication_failed";
      this.debugLog("Failed to connect", err);
      return;
    }
    this.status = "authenticated";
    this.connectionCheck = this.validateRootFolder();
  }

  /**
   * verbose debug messages
   */
  private debugLog(message: string, param: unknown = "", ...params: unknown[]) {
    if (this.printDebug) console.log(`[DEBUG]${message}`, param, ...params);
  }

  /** The status as a human-readable message, e.g. "authentication failed". */
  private statusMessage(): string {
    return this.status.replaceAll("_", " ");
  }

  private hasErrorState(): boolean {
    return ERROR_STATUSES.includes(this.status);
  }

  private normalizePath(path: string): string {
    return path.startsWith("/") ? path : `/${path}`;
  }

  /** Prefixes a path (relative to the root folder) with the configured root folder. */
  private buildUrl(path: string): string {
    return `${this.normalizePath(this.config.rootFolder)}${this.normalizePath(path)}`;
  }

  /** Returns the connected client, or throws the current error status. */
  private async readyClient(): Promise<WebDAVClient> {
    await this.connectionCheck;
    if (!this.client || this.hasErrorState()) {
      throw new Error(this.statusMessage());
    }
    return this.client;
  }

  /**
   * Checks that the server is reachable and creates the root folder if needed.
   * Never rejects: every failure becomes an error status.
   */
  private async validateRootFolder(): Promise<void> {
    if (!this.client) return;
    this.debugLog("checking connection");
    try {
      await this.client.getDirectoryContents("/");
      await this.createFolder("");
      this.status = "ready";
      this.debugLog("✅ Connected");
    } catch (err) {
      this.debugLog("error validating", err);
      this.status = statusForError(err);
    }
  }

  /**
   * Creates a folder (and any missing parents) if it doesn't exist yet.
   * @param path relative to the root folder
   */
  private async createFolder(path: string): Promise<void> {
    const client = this.client!;
    const url = this.buildUrl(path);
    if (!(await client.exists(url))) {
      await client.createDirectory(url, { recursive: true });
    }
  }

  private recordingFolder(promptId: string): string {
    return `/${MAIN_FOLDERS.RECORDINGS_FOLDER}/${promptId}`;
  }

  /** Uploads one clip's audio. Throws if the server doesn't accept it. */
  private async uploadAudio(client: WebDAVClient, clip: ClipRecord) {
    const path = `${this.recordingFolder(clip.promptId)}/${clip.clipId}.wav`;
    this.debugLog("sending file ", path);
    const saved = await client.putFileContents(
      this.buildUrl(path),
      await clip.audioData.arrayBuffer(),
    );
    if (!saved) throw new Error(`Failed to save audio file ${path}`);
  }

  /**
   * Adds entries to a speaker's metadata file. Calls are queued so that two saves
   * in this tab can't both read the old file and drop each other's entries.
   * @param filename metadata filename, relative to the metadata folder
   */
  private appendSpeakerMetadata(
    client: WebDAVClient,
    filename: string,
    entries: AudioMetadata[],
  ): Promise<void> {
    const update = this.metadataQueue.then(() =>
      this.writeSpeakerMetadata(client, filename, entries),
    );
    // Keep the queue going even if this update fails.
    this.metadataQueue = update.catch(() => undefined);
    return update;
  }

  /**
   * Reads, updates and writes a speaker's metadata file while holding a WebDAV lock
   * on it (when the server supports locking), so other tabs/devices can't write it
   * at the same time.
   *
   * Entries replace existing ones with the same clipId, so retrying a save doesn't
   * duplicate metadata.
   *
   * FIXME: servers without LOCK support get no protection against a write from
   * another tab or device; an ETag If-Match write with a retry would cover them.
   */
  private async writeSpeakerMetadata(
    client: WebDAVClient,
    filename: string,
    entries: AudioMetadata[],
  ): Promise<void> {
    await this.createFolder(MAIN_FOLDERS.METADATA_FOLDER);
    const filePath = this.buildUrl(
      `${MAIN_FOLDERS.METADATA_FOLDER}/${filename}`,
    );
    const fileExists = await client.exists(filePath);
    const lockToken = fileExists ? await this.tryLock(client, filePath) : null;

    try {
      const existing = fileExists
        ? await this.readSpeakerMetadata(client, filePath)
        : [];
      const newClipIds = new Set(entries.map((entry) => entry.clipId));
      const updated = existing
        .filter((entry) => !newClipIds.has(entry.clipId))
        .concat(entries);

      const saved = await client.putFileContents(
        filePath,
        JSON.stringify(updated),
        // A locked file can only be written by sending the lock token.
        lockToken ? { headers: { If: `(<${lockToken}>)` } } : {},
      );
      if (!saved) throw new Error(`Failed to save metadata file ${filePath}`);
    } finally {
      if (lockToken) {
        await client
          .unlock(filePath, `<${lockToken}>`)
          .catch((err: unknown) =>
            this.debugLog("ERR unlocking", filePath, err),
          );
      }
    }
  }

  private async readSpeakerMetadata(
    client: WebDAVClient,
    filePath: string,
  ): Promise<AudioMetadata[]> {
    const fileContent = (await client.getFileContents(filePath, {
      format: "text",
    })) as string;
    return fileContent ? JSON.parse(fileContent) : [];
  }

  /** Locks a file, returning the lock token, or null if the server doesn't support locking. */
  private async tryLock(
    client: WebDAVClient,
    filePath: string,
  ): Promise<string | null> {
    try {
      const lock = await client.lock(filePath);
      return lock.token;
    } catch (err) {
      this.debugLog("ERR locking ", filePath, err);
      return null;
    }
  }

  /**
   * Saves one clip: the audio goes to {root_folder}/recordings/{prompt_id}/{clip_id}.wav
   * and the speaker's metadata file is updated.
   * @throws Error with the error status (e.g. "authentication failed") or the failed step
   */
  async saveRecording(clip: ClipRecord): Promise<void> {
    return this.batchSaveRecordings([clip]);
  }

  /**
   * Saves several clips, possibly for different prompts and speakers.
   * Metadata is written only for clips whose audio uploaded; if any upload fails,
   * this throws after saving the rest, and retrying the whole batch is safe.
   * @throws Error with the error status (e.g. "authentication failed") or the failed step
   */
  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    this.debugLog("batchSaveRecordings", clips);
    if (clips.length === 0) return;
    const client = await this.readyClient();

    // Create each prompt folder once, before the parallel uploads, so they don't race.
    for (const promptId of new Set(clips.map((clip) => clip.promptId))) {
      await this.createFolder(this.recordingFolder(promptId));
    }

    const uploads = await Promise.allSettled(
      clips.map((clip) => this.uploadAudio(client, clip)),
    );
    const savedClips = clips.filter(
      (_, index) => uploads[index].status === "fulfilled",
    );

    for (const [filename, speakerClips] of groupBySpeakerFile(savedClips)) {
      await this.appendSpeakerMetadata(
        client,
        filename,
        speakerClips.map(toAudioMetadata),
      );
    }

    const failedCount = clips.length - savedClips.length;
    if (failedCount > 0) {
      this.debugLog("failed uploads", uploads);
      throw new Error(
        `Failed to save ${failedCount} of ${clips.length} recordings`,
      );
    }
    this.debugLog("✅ batchSaveRecordings");
  }

  /**
   * Re-checks the connection, so the adaptor recovers once a server problem is fixed.
   * @returns the Health Status {ok:boolean, message:string}
   */
  async healthCheck(): Promise<HealthStatus> {
    if (this.client) {
      this.connectionCheck = this.validateRootFolder();
      await this.connectionCheck;
    }
    return {
      ok: !this.hasErrorState(),
      message: this.statusMessage(),
    };
  }
}

/** Maps a failed request to the error status shown to the user. */
function statusForError(err: unknown): StorageAdaptorStatus {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("401")) return "authentication_failed";
  if (message.includes("403")) return "insufficient_permission";
  if (message.includes("404")) return "incorrect_configuration";
  // Network/CORS failures, 5xx responses, etc.
  return "connection_failed";
}

/** Groups clips by the speaker metadata file they belong in. */
function groupBySpeakerFile(clips: ClipRecord[]): Map<string, ClipRecord[]> {
  const groups = new Map<string, ClipRecord[]>();
  for (const clip of clips) {
    const filename = speakerMetadataFilename(clip);
    groups.set(filename, [...(groups.get(filename) ?? []), clip]);
  }
  return groups;
}
