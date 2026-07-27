import type {
  ClipRecord,
  HealthStatus,
  StorageAdaptor,
  AudioMetadata,
} from "./types";
import { MAIN_FOLDERS } from "./types";
import { type GoogleDriveConfig, type GoogleAuthServiceConfig } from "./config";

const GOOGLE_DRIVE_API = "https://www.googleapis.com/drive/v3/files";
const TOKEN_KEY = "drive";
type GoogleFolderMeta = {
  name: string;
  id: string;
  parents?: string[] | null;
};
type GooglePermission = {
  role: string;
};

type GoogleCreateMeta = {
  name: string;
  mimeType: string;
  parents?: string[];
};
type GoogleAuthParams = {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  scope: string;
  include_granted_scopes?: string;
  //prompt: "consent",
  login_hint?: string;
  state: string;
};
type GoogleUserInfo = {
  emailAddress: string;
};
export type GoogleDriveStorageAdaptorStatus =
  | "initializing"
  | "authenticating"
  | "authentication_failed"
  | "authenticated"
  | "incorrect_configuration"
  | "insufficient_permission"
  | "ready";

/**
 * class GoogleDriveAuthService
 *
 * Get's access_token from google auth
 */
export class GoogleDriveAuthService {
  public token: string;
  private authConfig: GoogleAuthServiceConfig;

  /**
   *
   * @param authConfig : GoogleAuthServiceConfig
   */
  constructor(authConfig: GoogleAuthServiceConfig) {
    this.authConfig = authConfig;
    this.token =
      window.sessionStorage.getItem(TOKEN_KEY) || this.getTokens() || "";
  }
  /**
   *
   * @param login_hint string user address
   * @returns
   */
  public async oauthSignIn(login_hint?: string | undefined): Promise<string> {
    return new Promise((resolve, reject) => {
      //console.log("oauthSignIn login");
      if (this.getTokens().length > 0) {
        //console.log("token already found");
        resolve(this.token);
        return;
      }
      // Google's OAuth 2.0 endpoint for requesting an access token
      const oauth2Endpoint = "https://accounts.google.com/o/oauth2/v2/auth";

      // Create <form> element to submit parameters to OAuth 2.0 endpoint.
      const form = window.document.createElement("form");
      form.id = "loginForm";
      form.setAttribute("method", "GET"); // Send as a GET request.
      form.setAttribute("action", oauth2Endpoint);

      // Parameters to pass to OAuth 2.0 endpoint.
      const params: GoogleAuthParams = {
        client_id: this.authConfig.clientId,
        redirect_uri: this.authConfig.redirectUri,
        response_type: "token",
        scope: "https://www.googleapis.com/auth/drive.file",
        include_granted_scopes: "true",
        //prompt: "consent",
        login_hint: login_hint,
        state: login_hint ? "refresh" : "login",
      };

      const popup = window.open(
        "",
        params.state,
        "width=600,height=400,menubar=false,location=false",
      );

      if (popup) form.target = params.state || "_blank";

      //console.log("setting up for access token", popup);

      // Add form parameters as hidden input values.
      for (const p in params) {
        const key = p as keyof GoogleAuthParams;
        const val = params[key];
        if (val !== undefined && val !== null) {
          const input = document.createElement("input");
          input.setAttribute("type", "hidden");
          input.setAttribute("name", p);
          input.setAttribute("value", String(val));
          form.appendChild(input);
        }
      }

      // Add form to page and submit it to open the OAuth 2.0 endpoint.
      window.document.body.appendChild(form);
      form.submit();
      const checkResponse = async (popup: Window | null) => {
        try {
          if (popup && popup.location.hash.indexOf("state=") > -1) {
            //console.log("popup", popup.location.hash);
            const data = popup.location.hash
              .split("&")
              .map((row) => row.split("="))
              .filter((row) => row.includes("access_token"));
            //console.log("popup tokens", data[0][0]);
            if (data.length === 1) {
              this.token = data[0][1];

              //save token
              window.sessionStorage.setItem(TOKEN_KEY, this.token);
            }

            popup?.close();

            return resolve(this.token);
          }
        } catch (err) {
          //ignore cross origin error
          if (!(err as Error).message.toLowerCase().includes("cross-origin"))
            console.error(err);
        }
        if (popup) {
          if (!popup.closed) {
            //keep checking the popup for access_token
            setTimeout(() => checkResponse(popup), 800);
          } else {
            reject(new Error("Popup closed prematurely"));
          }
        }
      };

      form.remove();
      window.document.getElementById("loginForm")?.remove();
      //console.log("checking response");
      if (popup) checkResponse(popup);
      else resolve("");
    });
  }

  /**
   *
   * @returns string: access_token
   */
  public getTokens(): string {
    if (this.token === "") {
      const data = window.location.hash
        .split("&")
        .map((row) => row.split("="))
        .filter((row) => row.includes("access_token"));
      //console.log("get url tokens", data[0]);
      if (data.length === 1) {
        this.token = data[0][1];

        //save token
        window.sessionStorage.setItem(TOKEN_KEY, this.token);
      }
    }
    return this.token;
  }
}
/**
 * class **GoogleDriveStorageAdaptor**
 * implements StorageAdaptor
 *
 * Connects to a google drive using a user's google account
 *
 * Configuration, Session and Permission issues are thrown as Errors.
 * Your Application logic must handle these
 *
 * **RISK INFORMATION**
 *
 * The folder provided via config must be shared with the user, granting write access to that folder.
 * Any account with write access to the shared folder can create, modify, or delete files in it,
 * whether through this application or directly via Drive (web UI, desktop sync, other API clients).
 * This adaptor has no way to prevent or detect such changes, so data integrity depends entirely on
 * trusting every account the folder is shared with and on Drive's own sharing/permission controls.
 *
 * @param driveConfig **GoogleDriveConfig**, project configuration
 * @param authConfig **GoogleAuthServiceConfig**, valid Oauth Credentials
 * @param printDebug **boolean**, optional flag to enter verbose mode
 */
export class GoogleDriveStorageAdaptor implements StorageAdaptor {
  private rootFolderId!: string;
  private foldersMetaCache: GoogleFolderMeta[] = [];
  public userInfo!: GoogleUserInfo;
  private driveConfig: GoogleDriveConfig;
  private accessToken!: string;
  private printDebug: boolean = false;
  private authConfig: GoogleAuthServiceConfig;
  public status: GoogleDriveStorageAdaptorStatus = "initializing";

  private speakerMetadataPath = (clip: ClipRecord) =>
    `clips-${clip.speakerId}.json`;

  /**
   * Use the GoogleAuthService to get the refresh token
   * @param driveConfig project configuration
   * @param authConfig valid Oauth Credentials
   * @param printDebug optional flag to enter verbose mode
  
   * ]
   */
  constructor(
    driveConfig: GoogleDriveConfig,
    authConfig: GoogleAuthServiceConfig,

    printDebug: boolean = false,
  ) {
    this.driveConfig = driveConfig;
    this.authConfig = authConfig;
    this.printDebug = printDebug;
  }
  private async authenticate(): Promise<void> {
    this.status = "authenticating";
    this.debugLog("authenticating");
    const service = new GoogleDriveAuthService(this.authConfig);
    await service.oauthSignIn(this.userInfo?.emailAddress);
    this.debugLog("authentication completed");
    this.accessToken =
      window.sessionStorage.getItem(TOKEN_KEY) || service.token;
    this.status = "authenticated";
  }
  private reAuthenticate(): Promise<void> {
    //re-login
    window.sessionStorage.removeItem(TOKEN_KEY);
    const popup = window.open("");
    if (popup) {
      popup.close();
      return this.authenticate();
    }

    //TODO: save state before re-load
    //no popup support
    setTimeout(
      () =>
        (window.location.href = window.location.href.substring(
          0,
          window.location.href.indexOf("#"),
        )),
      800,
    );

    return Promise.resolve();
  }
  private async checkSessionStatus(): Promise<boolean> {
    // Small metadata check to evaluate API connection viability
    const response = await fetch(
      "https://www.googleapis.com/drive/v3/about?fields=user",
      {
        method: "GET",
        headers: { Authorization: `Bearer ${this.accessToken}` },
      },
    );

    if (response.ok) {
      const user = (await response.json())?.user;

      if (user?.emailAddress) {
        this.userInfo = user;
        //console.log(this.userInfo, response);
        window.sessionStorage.setItem("user", JSON.stringify(this.userInfo));
        return true;
      } else {
        this.status = "authentication_failed";
        throw new Error("Account not found");
      }
    } else {
      throw new Error(response.status + ": " + response.statusText);
    }
  }

  private async validateSessionStatus(): Promise<boolean> {
    try {
      await this.checkSessionStatus();
    } catch (err) {
      if ((err as Error).message.includes("401")) {
        await this.reAuthenticate();
        return this.checkSessionStatus();
      }
      throw err;
    }
    return Promise.resolve(true);
  }

  private async waitForStatus(
    status: GoogleDriveStorageAdaptorStatus,
  ): Promise<void> {
    if (status === this.status) {
      return Promise.resolve();
    }
    if (this.hasErrorState()) throw new Error(this.status);
    await new Promise((resolve) => setTimeout(resolve, 100));
    return this.waitForStatus(status);
  }
  private hasErrorState(): boolean {
    return [
      "incorrect_configuration",
      "insufficient_permission",
      "authentication_failed",
    ].includes(this.status);
  }
  private fetchErrorMessage(response: Response): Error {
    return new Error(`${response.status}: ${response.statusText}`);
  }
  /**
   * Escapes a value for safe interpolation into a Drive `q` search string.
   * Per the Drive API query syntax, `\` and `'` must be backslash-escaped.
   */
  private escapeQueryValue(value: string): string {
    return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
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

  private driveGetRequestHead(): RequestInit {
    return {
      method: "GET",
      headers: { Authorization: `Bearer ${this.accessToken}` },
    };
  }

  private async driveFilesList(query: string): Promise<GoogleFolderMeta[]> {
    const listResponse = await fetch(
      `${GOOGLE_DRIVE_API}?q=${encodeURIComponent(query + " and trashed = false")}`,
      this.driveGetRequestHead(),
    );
    if (!listResponse.ok) throw this.fetchErrorMessage(listResponse);
    const list = await listResponse.json();
    return list.files;
  }

  private async driveFileCreate(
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
   * Checks the connection to the Drive
   * Initializes the folder structure.
   * **You must call this function before using the Adaptor**
   * @returns instance of this class
   * @throws Promise.reject
   * `Failed to validate session`
   * `--The account does not have access to the folder specified in the config--`,
   * `Editor/Owner permission to the folder required`
   */
  public async initializeDriveConnection(
    accessToken?: string,
  ): Promise<GoogleDriveStorageAdaptor> {
    this.debugLog("init GoogleDriveStorageAdaptor", this.driveConfig);
    if (accessToken) this.accessToken = accessToken;
    else await this.authenticate();
    if (await this.validateSessionStatus()) {
      this.debugLog("init GoogleDriveStorageAdaptor", this.status);

      await this.initializeFolderStructure();
    } else {
      throw new Error("Failed to validate session");
    }
    return this;
  }

  /**
   * Sets up the directory structure /caching the main folder structure.
   * Because of `drive.file`, the app MUST create these folders to see them.
   */
  private async initializeFolderStructure(): Promise<void> {
    // confirm the root folder id
    this.rootFolderId = this.driveConfig.rootFolderId;
    if (this.rootFolderId == null) {
      this.status = "incorrect_configuration";
      throw new Error(
        `--The account does not have access to the folder specified in the config--`,
      );
    }
    this.debugLog(
      "initializeFolderStructure root folder id ",
      this.rootFolderId,
    );
    this.debugLog("  ✅ Connected to Folder");

    try {
      if (!(await this.canEditFile(this.rootFolderId))) {
        this.status = "insufficient_permission";
        throw new Error(`Editor/Owner permission to the folder required`);
      }
    } catch (error) {
      this.status = "insufficient_permission";
      throw new Error(
        `--The account does not have access to the folder specified in the config--\r\n${error}`,
      );
    }
    this.debugLog("   ✅ Can write to shared folder");

    //load folders
    this.debugLog("initializeFolderStructure get current folder list");
    const list = await this.driveFilesList(
      `mimeType = 'application/vnd.google-apps.folder' and '${this.escapeQueryValue(this.rootFolderId)}' in parents`,
    );
    this.debugLog("initializeFolderStructure folder found", list);

    if (list)
      for (const folder of list)
        if (folder.name && folder.id)
          this.foldersMetaCache.push({
            name: folder.name,
            parents: [this.rootFolderId],
            id: folder.id,
          });
    this.debugLog("cache folder list", this.foldersMetaCache);
    this.debugLog("  ✅ Cached shared folder subfolder list");

    // 2. Create nested subdirectories
    for (const folderName of Object.values(MAIN_FOLDERS)) {
      this.debugLog("initializeFolderStructure create or find ", folderName);
      const folder = await this.getOrCreateFolder(
        folderName,
        this.rootFolderId,
      );
      if (folder && !(await this.canEditFile(folder.id))) {
        this.status = "insufficient_permission";
        throw new Error(
          `Editor permission to the folder ${folder.name}' required`,
        );
      }
      this.debugLog("  ✅ Created or found ", folderName);
    }
    this.status = "ready";
    console.info("✅ GoogleDriveStorageAdaptor is ready");
  }
  /**
   * get user permissions for the file/folder
   * @param fileId The unique Google Drive file identifier
   * @returns list of roles
   */
  private async getPermissions(fileId: string): Promise<GooglePermission[]> {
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
  private async canEditFile(fileId: string): Promise<boolean> {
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
  private async getOrCreateFolder(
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
    if (find.length === 1 && find[0].id) {
      return {
        name: name,
        parents: find[0].parents,
        id: find[0].id,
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
  private async driveGetFileMeta(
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
  private async driveGetFileData(fileId: string): Promise<Blob | null> {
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
  private async writeFile(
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
        `https://www.googleapis.com/upload/drive/v3/files/${fileId}`,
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
  private async updateFile(fileId: string, file: Blob): Promise<string> {
    this.debugLog("updateFile", fileId, file.type);
    return new Promise((resolve, reject) => {
      try {
        const metadata = {
          fileId,
        };
        const boundary = `-------------${Date.now()}`;
        const delimiter = "\r\n--" + boundary + "\r\n";
        const close_delim = "\r\n--" + boundary + "--";
        const accessToken = this.accessToken;
        const reader = new FileReader();
        reader.onloadend = async () => {
          const uri = reader.result as string;
          const multipartRequestBody =
            delimiter +
            "Content-Type: application/json\r\n\r\n" +
            JSON.stringify(metadata) +
            delimiter +
            "Content-Type: " +
            file.type +
            "\r\n" +
            "Content-Transfer-Encoding: base64\r\n" +
            "\r\n" +
            uri.substring(uri.indexOf(",") + 1) +
            close_delim;

          const response = await fetch(
            `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=id`,
            {
              method: "PATCH",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-type": `multipart/related; boundary=${boundary}`,
              },
              body: multipartRequestBody,
            },
          );
          if (!response.ok) return reject(this.fetchErrorMessage(response));
          this.debugLog("✅ updateFile ", fileId);
          return resolve(fileId);
        };
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(file);
      } catch (err) {
        console.log("update error", err);
        return reject(err);
      }
    });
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

  /**
   * retrieve the speaker meta data from the path provided
   * @param path
   * @returns Speaker Meta and The unique Google Drive file identifier
   */

  async getSpeakerMetaData(path: string): Promise<[AudioMetadata[], string]> {
    try {
      const metaFolderInfo = await this.getOrCreateFolder(
        MAIN_FOLDERS.METADATA_FOLDER,
        this.rootFolderId,
      );
      if (metaFolderInfo) {
        const file = await this.driveGetFileMeta(path, metaFolderInfo.id);

        if (file && file.id)
          return [await this.readJsonFile<AudioMetadata[]>(file.id), file.id];
      }
    } catch (err) {
      this.debugLog("ERROR getSpeakerMetaData " + path + "\n\n" + err);
      throw err;
    }
    return [[], ""];
  }
  private async saveSpeakerMetaData(
    path: string,
    metadata: AudioMetadata[],
  ): Promise<string> {
    const metaInfo = await this.getSpeakerMetaData(path);

    let speakerRecord: AudioMetadata[] = metaInfo[0] || [];
    const metaFileID: string = metaInfo[1];
    speakerRecord = speakerRecord.concat(metadata);
    //console.log("speaker record", speakerRecord, metadata);
    const mimeType = "application/json";
    //decide if this is a new file or it is an update
    if (metaFileID === "") {
      //is a new file
      const metaFolderInfo = await this.getOrCreateFolder(
        MAIN_FOLDERS.METADATA_FOLDER,
        this.rootFolderId,
      );
      if (metaFolderInfo)
        return this.writeFile(
          path,
          new Blob([JSON.stringify(speakerRecord)], {
            type: mimeType,
          }),
          [metaFolderInfo?.id],
        );
    }
    return this.updateFile(
      metaFileID,
      new Blob([JSON.stringify(speakerRecord)], {
        type: mimeType,
      }),
    );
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
    if (!(await this.validateSessionStatus())) {
      //check session
      throw new Error("Failed to validate session");
    }

    const { audioData, ...metadata } = clip;

    const targetFolderId = await this.getOrCreateSentenceFolder(
      metadata.sentenceId,
    );
    if (targetFolderId) {
      await this.writeFile(`${metadata.clipId}.wav`, audioData, [
        targetFolderId,
      ]);
      await this.saveSpeakerMetaData(this.speakerMetadataPath(clip), [
        metadata,
      ]);

      this.debugLog("✅ saveRecording ", metadata);
    } else {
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

    if (!(await this.validateSessionStatus())) {
      throw new Error("Failed to validate session");
    }
    const subFolder = await this.getOrCreateSentenceFolder(clips[0].sentenceId);
    if (subFolder) {
      //save all the audio
      const saveAudios = clips.map(async (clip) => {
        return this.writeFile(`${clip.clipId}.wav`, clip.audioData, [
          subFolder,
        ]);
      });

      await Promise.allSettled(saveAudios);

      const metadata = clips.map<AudioMetadata>(
        ({ audioData, ...metadata }) => {
          void audioData;
          return metadata;
        },
      );
      const metaFilename = this.speakerMetadataPath(clips[0]);
      await this.saveSpeakerMetaData(metaFilename, metadata);
      this.debugLog("✅ batchSaveRecordings ", metadata);
    } else {
      throw new Error("Failed to save, could not create folder");
    }
    return Promise.resolve();
  }
  /**
   * check API connection viability
   * @returns the Health Status {ok:boolean, message:string}
   */
  async healthCheck(): Promise<HealthStatus> {
    if (this.hasErrorState()) {
      return {
        ok: false,
        message: this.status.replace("_", " "),
      };
    }
    try {
      await this.validateSessionStatus();
    } catch (err) {
      return {
        ok: false,
        message: (err as Error).message || "failed to validate session",
      };
    }
    return {
      ok: true,
      message: this.status.replace("_", " "),
    };
  }

  /**
   * created a folder under recordings with the sentence id provided
   * the path will be {project_folder}/recordings/{sentence_id}/
   * @param sentenceId
   * @returns fileId
   */
  private async getOrCreateSentenceFolder(
    sentenceId: string,
  ): Promise<string | null> {
    this.debugLog("getOrCreateSentenceFolder", sentenceId);
    //check status
    if (this.hasErrorState()) {
      throw new Error(this.status.replace("_", " "));
    }
    this.debugLog("Check session");
    if (!(await this.validateSessionStatus())) {
      throw new Error("failed to validate session");
    }
    const recordingFolder = await this.getOrCreateFolder(
      MAIN_FOLDERS.RECORDINGS_FOLDER,
      this.rootFolderId,
    );
    if (recordingFolder) {
      const folder = await this.getOrCreateFolder(
        sentenceId,
        recordingFolder.id,
      );
      if (folder) return folder.id;
    }
    return null;
  }
}
