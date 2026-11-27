import {
  type ClipRecord,
  type HealthStatus,
  type StorageAdaptor,
  type AudioMetadata,
  StorageAdaptorStatus,
  speakerMetadataFilename,
} from "./types";
import { MAIN_FOLDERS } from "./types";
import type { CommunityConfig, WebDAVConfig } from "./config";
import {
  createClient,
  WebDAVClient,
  AuthType,
  WebDAVClientOptions,
  LockResponse,
} from "webdav";

/**
 * This is instance of the Storage Adaptor for WebDAV backend
 * for this client to successfully connect to your server,
 * your server must have the following header values in each response
 *
 * Access-Control-Allow-Origin "APP_URL" P.S "*" is not acceptable
 *
 * Access-Control-Allow-Credentials "true"
 *
 * Access-Control-Allow-Methods "GET, POST, OPTIONS, PUT, DELETE, MKCOL, PROPFIND"
 *
 * Access-Control-Allow-Headers "Authorization, Content-Type, OCS-APIRequest, X-Requested-With, If-Match, If-None-Match, Depth"
 */
export class WebDAVStorageAdaptor implements StorageAdaptor {
  // Assigned in the constructor unless createClient() fails; in that case the status is
  // "authentication_failed" and public methods bail out before touching the client.
  private client!: WebDAVClient;
  private clientConfig: WebDAVConfig;
  private clientAuthType: AuthType = AuthType.Auto;
  private lock!: LockResponse | null;
  private lockPath!: string | null;
  private printDebug: boolean;
  private status: StorageAdaptorStatus = "initializing";

  /**
   * @param config WebDAV connection config.
   */
  constructor(
    private readonly config: WebDAVConfig,
    printDebug = false,
  ) {
    this.clientConfig = config;
    this.printDebug = printDebug;
    let connectionOptions: WebDAVClientOptions = {};

    if (config) {
      if (this.config.tokenGeneratorURL) {
        this.clientAuthType = AuthType.Token;
        //TODO: get the token
        const token = { access_token: "", refresh_token: "", token_type: "" };
        connectionOptions = {
          token: token,
        };
      } else if (this.config.username && this.config.password) {
        this.clientAuthType = AuthType.Password;
        connectionOptions = {
          username: this.config.username,
          password: this.config.password,
        };
      }
    } else {
      this.clientAuthType = AuthType.None;
    }
    this.status = "authenticating";

    try {
      this.client = createClient(this.clientConfig.endPoint, {
        authType: this.clientAuthType,
        ...connectionOptions,
        headers: {
          "OCS-APIRequest": "true",
        },
      });
    } catch (err) {
      this.status = "authentication_failed";
      this.debugLog("Failed to connect", err);
      //TODO: should this error be thrown or handled by the caller? throw err;
      // Stop here so the failure status isn't overwritten below.
      return;
    }
    this.status = "authenticated";
    this.validateRootFolder().catch(() => null); //TODO: should this error be thrown or handled by the caller?
  }
  /**
   * verbose debug messages
   * @param message
   * @param param
   * @param params
   */
  private debugLog(message: string, param: unknown = "", ...params: unknown[]) {
    if (this.printDebug) console.log(`[DEBUG]${message}`, param, ...params);
  }

  private get baseUrl(): string {
    return this.clientConfig.rootFolder;
  }
  private normalizePath(path: string): string {
    return path.startsWith("/") ? path : `/${path}`;
  }
  private buildUrl(path: string): string {
    return `${this.normalizePath(this.baseUrl)}${this.normalizePath(path)}`;
  }

  /**
   * Create folder using the root folder as the base
   * @param path Do not include the root folder
   */
  private async createFolder(path: string) {
    if ((await this.client.exists(this.buildUrl(path))) === false) {
      try {
        await this.client.createDirectory(this.buildUrl(path), {
          recursive: true,
        });
      } catch (err) {
        if ((err as Error).message.includes("403")) {
          this.status = "insufficient_permission";
        }
        throw err;
      }
    }
  }
  private async lockFile(filePath: string) {
    if (this.lock) await this.unlockFile();
    try {
      this.lock = await this.client.lock(filePath);
      this.lockPath = filePath;
    } catch (err) {
      //Server does not support locking
      this.debugLog("ERR locking ", filePath, err);
    }
  }
  private async unlockFile() {
    if (this.lock && this.lockPath)
      await this.client.unlock(this.lockPath, this.lock.token);
    this.lock = null;
    this.lockPath = null;
  }
  /**
   * check's and create the root folder provided in the config
   */
  private async validateRootFolder() {
    this.debugLog("checking connection");
    try {
      const items = await this.client.getDirectoryContents("/");
      this.status = "ready";
      this.debugLog("connected", items);
    } catch (err) {
      this.debugLog("error validating", err);
      const msg = (err as Error).message;
      if (msg.includes("401")) {
        this.status = "authentication_failed";
      } else if (msg.includes("404")) {
        this.status = "incorrect_configuration";
      }

      throw err;
    }

    await this.createFolder("");
    this.debugLog("✅ Connected");
  }
  /**
   * writes a file to the drive
   * @param path / filename
   * @param file Blob
   * @returns
   */
  private async writeFile(path: string, file: Blob): Promise<boolean> {
    // webdav.putFileContents expects: string | BufferLike | Readable
    // Convert Blob -> Node Buffer.

    const arrayBuffer = await file.arrayBuffer();
    this.debugLog("sending file ", path);
    return this.client.putFileContents(this.buildUrl(path), arrayBuffer);
  }
  /**
   * retrieve the speaker meta data from the path provided
   * @param path
   * @returns Speaker Meta
   */

  async getSpeakerMetaData(path: string): Promise<AudioMetadata[]> {
    if (this.hasErrorState()) {
      throw new Error(this.status.replace("_", " "));
    }
    try {
      await this.createFolder(MAIN_FOLDERS.METADATA_FOLDER);
      const filePath = this.buildUrl(
        MAIN_FOLDERS.METADATA_FOLDER + this.normalizePath(path),
      );
      if ((await this.client.exists(filePath)) !== false) {
        this.lockFile(filePath);
        const fileContent: string = (await this.client.getFileContents(
          filePath,
          { format: "text" },
        )) as string;

        if (fileContent) {
          return JSON.parse(fileContent);
        }
      }
    } catch (err) {
      this.debugLog("ERROR getSpeakerMetaData " + path + "\n\n" + err);
      throw err;
    }
    return [];
  }
  /**
   * saveSpeakerMetaData save the speaker meta data, locks the file before writing.
   * You must call unlock to release the lock
   * @param path
   * @param metadata
   * @returns
   */
  private async saveSpeakerMetaData(
    path: string,
    metadata: AudioMetadata[],
  ): Promise<boolean> {
    const filePath = this.buildUrl(
      MAIN_FOLDERS.METADATA_FOLDER + this.normalizePath(path),
    );
    let speakerRecord = await this.getSpeakerMetaData(path);

    speakerRecord = speakerRecord.concat(metadata);
    return this.client.putFileContents(filePath, JSON.stringify(speakerRecord));
  }
  /**
   * checks status against defined error states
   * @returns bool
   */
  private hasErrorState(): boolean {
    return [
      "incorrect_configuration",
      "insufficient_permission",
      "authentication_failed",
    ].includes(this.status);
  }
  /**
   * watches the stats and resolves based on the desired status
   * @param status
   * @returns
   */
  private async waitForStatus(status: StorageAdaptorStatus): Promise<void> {
    if (status === this.status) {
      return Promise.resolve();
    }
    if (this.hasErrorState()) throw new Error(this.status);
    await new Promise((resolve) => setTimeout(resolve, 100));
    return this.waitForStatus(status);
  }
  /**
   * Takes a clip and saves it the drive.
   * The audio would be save in the folder {project_folder}/recordings/{sentence_id}/{clip_id}.wav
   * The meta data of the speaker would be updated
   * @param clip
   * @throws Error "incorrect configuration", "insufficient permission",
   * "Failed to validate session","Failed to save the file, could not create folder"
   */
  async saveRecording(clip: ClipRecord): Promise<void> {
    this.debugLog("saveRecording", clip);
    //check status
    if (this.hasErrorState()) {
      throw new Error(this.status.replace("_", " "));
    }
    if (this.status !== "ready") {
      await this.waitForStatus("ready");
    }

    const { audioData, ...metadata } = clip;
    try {
      const sentenceFolder = `/${MAIN_FOLDERS.PROMPT_FOLDER}/${metadata.promptId}`;
      await this.createFolder(sentenceFolder);
      if (
        await this.writeFile(
          `${sentenceFolder}/${metadata.clipId}.wav`,
          audioData,
        )
      ) {
        await this.saveSpeakerMetaData(speakerMetadataFilename(clip), [
          metadata,
        ]);
        //unlock the speaker file
        this.unlockFile();

        this.debugLog("✅ saveRecording ", metadata);
      } else {
        this.debugLog("failed to save audio file");
        throw new Error("failed to save audio file");
      }
    } catch (err) {
      this.debugLog("error saving record", err);
      throw new Error("Failed to save the file, could not create folder");
    }

    return Promise.resolve();
  }

  /**
   * Takes a list of clips and saves it the drive.
   * The audio would be save in the folder {project_folder}/recordings/{sentence_id}/{clip_id}.wav
   * The meta data of the speaker would be updated
   * @param clips
   * @throws Error "incorrect configuration", "insufficient permission",
   * "Failed to validate session","Failed to save the file, could not create folder"
   */
  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    this.debugLog("saveRecording", clips);
    //check status
    if (this.hasErrorState()) {
      throw new Error(this.status.replace("_", " "));
    }

    if (this.status !== "ready") {
      await this.waitForStatus("ready");
    }
    //check session
    try {
      const sentenceFolder = `/${MAIN_FOLDERS.PROMPT_FOLDER}/${clips[0].promptId}`;
      await this.createFolder(sentenceFolder);

      //save all the audio
      const saveAudios = clips.map(async (clip) => {
        return this.writeFile(
          `${sentenceFolder}/${clip.clipId}.wav`,
          clip.audioData,
        );
      });

      await Promise.allSettled(saveAudios);

      const metadata = clips.map<AudioMetadata>(
        ({ audioData, ...metadata }) => {
          void audioData;
          return metadata;
        },
      );
      const metaFilename = speakerMetadataFilename(clips[0]);
      await this.saveSpeakerMetaData(metaFilename, metadata);
      this.unlockFile();
    } catch (err) {
      this.debugLog("error batchSaveRecording", err);
      throw new Error("Failed to save");
    }
    return Promise.resolve();
  }
  /**
   * check API status
   * @returns the Health Status {ok:boolean, message:string}
   */
  async healthCheck(): Promise<HealthStatus> {
    if (this.hasErrorState()) {
      return {
        ok: false,
        message: this.status.replace("_", " "),
      };
    }
    await this.validateRootFolder().catch(() => null);
    return {
      ok: !this.hasErrorState(),
      message: this.status.replace("_", " "),
    };
  }

  getConfig?(): CommunityConfig {
    return this.config as unknown as CommunityConfig;
  }
}
