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
  | "authenticated"
  | "ready";
export class GoogleDriveClient {
  public token: string;
  private authConfig: GoogleAuthServiceConfig;

  constructor(authConfig: GoogleAuthServiceConfig) {
    this.authConfig = authConfig;
    this.token =
      window.sessionStorage.getItem(TOKEN_KEY) || this.getTokens() || "";
  }
  public async oauthSignIn(login_hint?: string | undefined): Promise<string> {
    return new Promise((resolve) => {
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

      //console.log("setting up for  access token", popup);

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
      const checkResponse = async (
        popup: Window | null,
        resolve: {
          (value: string | PromiseLike<string>): void;
          (arg0: string): void;
        },
      ) => {
        try {
          if (popup !== null && popup.location.hash.indexOf("state=") > -1) {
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

            resolve(this.token);
            //console.log("oauthSignIn got token");
            //console.log("oauthSignIn login completed");
          }
        } catch (err) {
          //ignore cross origin error
          if (!(err as Error).message.toLowerCase().includes("cross-origin"))
            console.error(err);
        }
        if (popup) {
          if (!popup.closed)
            //keep checking the popup for access_token
            setTimeout(() => checkResponse(popup, resolve), 800);
        }
      };

      form.remove();
      window.document.getElementById("loginForm")?.remove();
      //console.log("checking response");
      checkResponse(popup, resolve);
    });
  }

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
 * class GoogleDriveStorageAdaptor
 * implements StorageAdaptor
 * Connects to a google drive by impersonation a user
 *  Use the GoogleAuthService to get the refresh token
 * @param driveConfig project configuration
 * @param coordinatorRefreshToken valid refresh_token for the Oauth Credentials
 * @param printDebug optional flag to enter verbose mode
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
   * @param authConfig valid  Oauth Credentials
   * @param printDebug optional flag to enter verbose mode
   */
  constructor(
    driveConfig: GoogleDriveConfig,
    authConfig: GoogleAuthServiceConfig,

    printDebug: boolean = false,
  ) {
    this.driveConfig = driveConfig;
    this.authConfig = authConfig;
    this.printDebug = printDebug;
    this.authenticate()
      .then(() =>
        this.initializeDriveClient()
          .then(() => {
            this.debugLog("✅ GoogleDriveStorageAdaptor is ready");

            setInterval(() => {
              console.log("Session expired");
              this.reAuthenticate();
            }, 3590 * 1000);
            this.status = "ready";
          })
          .catch((err) => {
            console.log(err);
            if ((err.message as unknown as string).includes("401")) {
              this.reAuthenticate();
            }
          }),
      )
      .catch((err) => console.error(err));
  }
  private async authenticate(): Promise<void> {
    this.status = "authenticating";
    const client = new GoogleDriveClient(this.authConfig);
    await client.oauthSignIn(this.userInfo?.emailAddress);
    this.debugLog("authentication completed");
    this.accessToken = window.sessionStorage.getItem(TOKEN_KEY) || client.token;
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

  private async validateSessionStatus(): Promise<void> {
    const status = await this.healthCheck();
    if (!status.ok) await this.reAuthenticate();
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
    const list = await listResponse.json();
    return list.files;
  }

  private async driveFileCreate(
    body: GoogleCreateMeta,
  ): Promise<GoogleFolderMeta> {
    const createResponse = await fetch(`${GOOGLE_DRIVE_API}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.accessToken}` },
      body: JSON.stringify(body),
    });
    return createResponse.json();
  }
  /**
   * Checks the connection to the Drive
   * Initializes the folder structure
   * @returns instance of this class
   */
  public async initializeDriveClient(): Promise<GoogleDriveStorageAdaptor> {
    this.debugLog("init GoogleDriveStorageAdaptor", this.driveConfig);
    const status = await this.healthCheck();
    this.debugLog("init GoogleDriveStorageAdaptor", status);
    if (!status.ok) throw new Error(status.message);
    await this.initializeFolderStructure();
    console.info("✅ GoogleDriveStorageAdaptor is ready");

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
      throw new Error(
        `--The account does not have access to the folder  specified in the config--`,
      );
    }
    this.debugLog(
      "initializeFolderStructure root folder id ",
      this.rootFolderId,
    );
    console.info("  ✅ Connected to Folder");

    if (!(await this.canEditFile(this.rootFolderId))) {
      throw new Error(`Editor/Owner permission to the folder  required`);
    }
    console.info("   ✅ Can write to shared folder");

    //load folders
    this.debugLog("initializeFolderStructure get current folder list");
    const list = await this.driveFilesList(
      `mimeType = 'application/vnd.google-apps.folder' and '${this.rootFolderId}' in parents`,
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
    console.info("  ✅ Cached shared folder subfolder list");

    // 2. Create nested subdirectories
    for (const folderName of Object.values(MAIN_FOLDERS)) {
      this.debugLog("initializeFolderStructure create or find ", folderName);
      const folder = await this.getOrCreateFolder(
        folderName,
        this.rootFolderId,
      );
      if (!(await this.canEditFile(folder.id))) {
        throw new Error(
          `Editor permission to the folder ${folder.name}' required`,
        );
      }
      console.info("  ✅ Created or found ", folderName);
    }
  }
  /**
   * get user permissions for the file/folder
   * @param fileId The unique Google Drive file identifier
   * @returns   list of roles
   */
  private async getPermissions(fileId: string): Promise<GooglePermission[]> {
    const permissionResponse = await fetch(
      `${GOOGLE_DRIVE_API}/${fileId}/permissions`,
      this.driveGetRequestHead(),
    );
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
  ): Promise<GoogleFolderMeta> {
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
      `name = '${name}' and mimeType = 'application/vnd.google-apps.folder'` +
      (parentId ? ` and '${parentId}' in parents` : "");
    this.debugLog("init GoogleDriveStorageAdaptor.getOrCreateFolder", query);
    const find = await this.driveFilesList(query);
    this.debugLog(
      "init GoogleDriveStorageAdaptor.getOrCreateFolder query response",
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
   * @param alt
   * @returns the file Promise<GoogleFolderMeta | null>
   */
  private async driveGetFileMeta(
    name: string,
    parentId: string,
  ): Promise<GoogleFolderMeta | null> {
    const file = await this.driveFilesList(
      `name = '${name}' and '${parentId}' in parents and trashed = false`,
    );
    if (!file?.length || !file[0].id) return null;
    const response = await fetch(
      `${GOOGLE_DRIVE_API}/${file[0].id}`,
      this.driveGetRequestHead(),
    );
    return response.json();
  }
  /**
   * retrieves a file from the drive
   * @param name
   * @param parentId
   * @param alt
   * @returns the file Promise<GoogleFolderMeta | null>
   */
  private async driveGetFileData(fileId: string): Promise<Blob | null> {
    const response = await fetch(
      `${GOOGLE_DRIVE_API}/${fileId}?alt=media`,
      this.driveGetRequestHead(),
    );

    return response.blob();
  }
  /**
   * writes a file to the drive
   * @param name
   * @param mimeType
   * @param file Blob
   * @param parents list of the  unique Google Drive file identifier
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
    await this.updateFile(fileId, file);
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

          await fetch(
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

          this.debugLog("✅ updateFile ", fileId);
          return resolve(fileId);
        };
        reader.readAsDataURL(file);
      } catch (err) {
        console.log("update error", err);
        return reject(err);
      }
    });
  }
  /**
   * Download a text file
   * @param fileId  The unique Google Drive file identifier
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

      const file = await this.driveGetFileMeta(path, metaFolderInfo.id);
      console.log("got file", file);
      if (file && file.id)
        return [await this.readJsonFile<AudioMetadata[]>(file.id), file.id];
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
    console.log("speaker record", speakerRecord, metadata);
    const mimeType = "application/json";
    //decide if this is a new file or it is an update
    if (metaFileID === "") {
      //is a new file
      const metaFolderInfo = this.getOrCreateFolder(
        MAIN_FOLDERS.METADATA_FOLDER,
        this.rootFolderId,
      );
      return this.writeFile(
        path,
        new Blob([JSON.stringify(speakerRecord)], {
          type: mimeType,
        }),
        [(await metaFolderInfo).id],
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
   */
  async saveRecording(clip: ClipRecord): Promise<void> {
    this.debugLog("saveRecording", clip);
    //check session
    await this.validateSessionStatus();

    const { audioData, ...metadata } = clip;

    const targetFolderId = await this.getOrCreateSentenceFolder(
      metadata.sentenceId,
    );
    this.writeFile(`${metadata.clipId}.wav`, audioData, [targetFolderId]).then(
      () => {
        this.saveSpeakerMetaData(this.speakerMetadataPath(clip), [
          metadata,
        ]).then(() => {
          this.debugLog("✅ saveRecording ", metadata);
        });
      },
    );
  }

  // Stubs for your interface compliance
  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    this.debugLog("saveRecording", clips);
    //check session

    await this.validateSessionStatus();

    const subFolder = await this.getOrCreateSentenceFolder(clips[0].speakerId);
    //save all the audio
    const saveAudios = clips.map(async (clip) => {
      return this.writeFile(`${clip.clipId}.wav`, clip.audioData, [subFolder]);
    });

    Promise.allSettled(saveAudios).then(() => {
      const metadata = clips.map<AudioMetadata>(
        ({ audioData, ...metadata }) => {
          void audioData;
          return metadata;
        },
      );
      const metaFilename = this.speakerMetadataPath(clips[0]);
      this.saveSpeakerMetaData(metaFilename, metadata).then(() => {
        this.debugLog("✅ batchSaveRecordings ", metadata);
      });
    });
  }
  /**
   * check API connection viability
   * @returns the Health Status {ok:boolean, message:string}
   */
  async healthCheck(): Promise<HealthStatus> {
    try {
      // Small metadata check to evaluate API connection viability
      const response = await fetch(
        "https://www.googleapis.com/drive/v3/about?fields=user",
        {
          method: "GET",
          headers: { Authorization: `Bearer ${this.accessToken}` },
        },
      );
      const user = (await response.json())?.user;
      if (user?.emailAddress) {
        this.userInfo = user;
        //console.log(this.userInfo, response);
        window.sessionStorage.setItem("user", JSON.stringify(this.userInfo));
      }
      return {
        ok: response.ok,
        message: response.ok
          ? "✅ Connected to Google Drive"
          : `❌ Google API returned status ${response.status}`,
      };
    } catch (e) {
      return {
        ok: false,
        message: "  ❌ not connected to Google Drive \n" + e,
      };
    }
  }

  /**
   * created a folder under recordings with the sentence id  provided
   * the path will be {project_folder}/recordings/{sentence_id}/
   * @param sentenceId
   * @returns fileId
   */
  private async getOrCreateSentenceFolder(sentenceId: string): Promise<string> {
    this.debugLog("Check session");
    await this.validateSessionStatus();

    this.debugLog("getOrCreateSentenceFolder", sentenceId);
    const recordingFolder = await this.getOrCreateFolder(
      MAIN_FOLDERS.RECORDINGS_FOLDER,
      this.rootFolderId,
    );

    const folder = await this.getOrCreateFolder(sentenceId, recordingFolder.id);
    return folder.id;
  }
}
