import type {
  ClipRecord,
  HealthStatus,
  StorageAdaptor,
  AudioMetadata,
  GoogleDriveConfig,
} from "./types";
import { MAIN_FOLDERS } from "./types";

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
export class GoogleDriveClient {
  public token: string;
  private driveConfig: GoogleDriveConfig;

  constructor(driveConfig: GoogleDriveConfig) {
    this.driveConfig = driveConfig;
    this.token = window.sessionStorage.getItem(TOKEN_KEY) || "";
  }
  public async oauthSignIn(login_hint?: string | undefined): Promise<string> {
    return new Promise(async (resolve) => {
      //console.log("oauthSignIn login");
      if (this.token.length > 0) {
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
      let params: GoogleAuthParams = {
        client_id: this.driveConfig.clientId,
        redirect_uri: this.driveConfig.redirectUri,
        response_type: "token",
        scope: "https://www.googleapis.com/auth/drive.file",
        include_granted_scopes: "true",
        //prompt: "consent",
        login_hint: login_hint,
        state: login_hint ? "refresh" : "login",
      };

      let popup = window.open(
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
          if (!(err.message as string).toLowerCase().includes("cross-origin"))
            console.error(err.message);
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
  private accessToken: string;
  private printDebug: boolean = false;

  private speakerMetadataPath = (clip: ClipRecord) =>
    `clips-${clip.speakerId}.json`;

  /**
   * Use the GoogleAuthService to get the refresh token
   * @param driveConfig project configuration
   * @param accessToken valid access token for the Oauth Credentials
   * @param printDebug optional flag to enter verbose mode
   */
  constructor(
    driveConfig: GoogleDriveConfig,
    accessToken: string,
    printDebug: boolean = false,
  ) {
    this.driveConfig = driveConfig;
    this.accessToken = accessToken;
    this.printDebug = printDebug;
    this.initializeDriveClient()
      .then(() => {
        this.debugLog("✅ GoogleDriveStorageAdaptor is ready");

        setInterval(() => {
          console.log("Session expired");
          this.reAuthenticate();
        }, 3590 * 1000);
      })
      .catch((err) => {
        console.log(typeof err);
        if ((err.message as unknown as string).includes("401")) {
          this.reAuthenticate();
        }
      });
  }
  private reAuthenticate(): Promise<void> {
    return new Promise(async (resolve) => {
      //re-login
      window.sessionStorage.removeItem(TOKEN_KEY);
      const client = new GoogleDriveClient(this.driveConfig);
      await client.oauthSignIn(this.userInfo?.emailAddress);
      this.debugLog("Re authentication completed");
      this.accessToken = window.sessionStorage.getItem(TOKEN_KEY) || "";
      resolve();
    });
  }

  /**
   * verbose debug messages
   * @param message
   * @param param
   * @param params
   */
  private debugLog(message: string, param: any = "", ...params: any[]) {
    if (this.printDebug) console.log(`[DEBUG]${message}`, param, ...params);
  }
  private driveGetRequestHead(): RequestInit {
    return {
      method: "GET",
      headers: { Authorization: `Bearer ${this.accessToken}` },
    };
  }

  private async driveFilesList(query: string): Promise<GoogleFolderMeta[]> {
    return new Promise(async (resolve, reject) => {
      try {
        const listResponse = await fetch(
          `${GOOGLE_DRIVE_API}?q=${encodeURIComponent(query + " and trashed = false")}`,
          this.driveGetRequestHead(),
        );
        const listData = await listResponse.json();

        return resolve((listData.files as GoogleFolderMeta[]) || []);
      } catch (error) {
        reject(error);
      }
    });
  }

  private async driveFileCreate(
    body: GoogleCreateMeta,
  ): Promise<GoogleFolderMeta> {
    return new Promise(async (resolve, reject) => {
      try {
        const createResponse = await fetch(`${GOOGLE_DRIVE_API}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${this.accessToken}` },
          body: JSON.stringify(body),
        });
        const createData = await createResponse.json();
        resolve(createData);
      } catch (error) {
        reject(error);
      }
    });
  }
  /**
   * Checks the connection to the Drive
   * Initializes the folder structure
   * @returns instance of this class
   */
  public async initializeDriveClient(): Promise<GoogleDriveStorageAdaptor> {
    return new Promise(async (resolve, reject) => {
      this.debugLog("init GoogleDriveStorageAdaptor", this.driveConfig);
      const status = await this.healthCheck();
      this.debugLog("init GoogleDriveStorageAdaptor", status);
      if (!status.ok) return reject(new Error(status.message));
      await this.initializeFolderStructure();
      console.info("✅ GoogleDriveStorageAdaptor is ready");
      return resolve(this);
    });
  }

  /**
   * Sets up the directory structure /caching the main folder structure.
   * Because of `drive.file`, the app MUST create these folders to see them.
   */
  private async initializeFolderStructure(): Promise<void> {
    return new Promise(async (resolve, reject) => {
      // confirm the root folder id
      try {
        this.rootFolderId = this.driveConfig.folderId;
        this.debugLog(
          "initializeFolderStructure root folder id ",
          this.rootFolderId,
        );
        console.info("  ✅ Connected to Folder");
      } catch (err) {
        console.error(err);
        return reject(
          new Error(
            `--The account does not have access to the folder '${this.driveConfig.folderName}' specified in the config--`,
          ),
        );
      }
      if (!(await this.canEditFile(this.rootFolderId))) {
        return reject(
          new Error(
            `Editor/Owner permission to the folder '${this.driveConfig.folderName}' required`,
          ),
        );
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
          return reject(
            new Error(
              `Editor permission to the folder '${this.driveConfig.folderName}\\${folder.name}' required`,
            ),
          );
        }
        console.info("  ✅ Created or found ", folderName);
      }
      return resolve();
    });
  }
  /**
   * get user permissions for the file/folder
   * @param fileId The unique Google Drive file identifier
   * @returns   list of roles
   */
  private async getPermissions(fileId: string): Promise<GooglePermission[]> {
    return new Promise(async (resolve, reject) => {
      try {
        const permissionResponse = await fetch(
          `${GOOGLE_DRIVE_API}/${fileId}/permissions`,
          this.driveGetRequestHead(),
        );
        const permissionData = await permissionResponse.json();
        this.debugLog("list of permissions for the drive", permissionData);
        return resolve(permissionData.permissions);
      } catch (err) {
        this.debugLog("getPermissions", err);
        return reject(new Error(err as string));
      }
    });
  }
  /**
   * Looks for owner or editor role for the file
   * @param fileId The unique Google Drive file identifier
   * @returns true user can edit the file
   */
  private async canEditFile(fileId: string): Promise<boolean> {
    this.debugLog("checking permissions for the file", fileId);
    return new Promise(async (resolve, reject) => {
      //check permission
      try {
        const findWriterPermission =
          (await this.getPermissions(fileId))?.filter(
            (permission) =>
              permission &&
              permission.role &&
              ["writer", "owner"].includes(permission.role),
          ) || [];

        return resolve(findWriterPermission.length > 0);
      } catch (error) {
        return reject(new Error(error as string));
      }

      return resolve(false);
    });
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
    return new Promise(async (resolve, reject) => {
      //check for if folder exists in local cache
      const cache = this.foldersMetaCache.filter(
        (folder) =>
          folder.name === name &&
          parentId &&
          folder.parents?.includes(parentId),
      );
      if (cache.length === 1) {
        this.debugLog(name + " found in cache");
        return resolve(cache[0]);
      }
      //check for if folder already exists in drive
      let query =
        `name = '${name}' and mimeType = 'application/vnd.google-apps.folder'` +
        (parentId ? ` and '${parentId}' in parents` : "");
      this.debugLog("init GoogleDriveStorageAdaptor.getOrCreateFolder", query);
      const find = await this.driveFilesList(query);
      this.debugLog(
        "init GoogleDriveStorageAdaptor.getOrCreateFolder query response",
        find,
      );
      if (find.length === 1 && find[0].id) {
        return resolve({
          name: name,
          parents: find[0].parents,
          id: find[0].id,
        });
      }
      try {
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

          return resolve({ name: name, id: response.id, ...parents });
        }
      } catch (error) {
        return reject(Error(("Cannot create folder\n" + error) as string));
      }

      return reject(Error("Failed to create folder"));
    });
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
    return new Promise(async (resolve, reject) => {
      try {
        const file = await this.driveFilesList(
          `name = '${name}' and '${parentId}' in parents and trashed = false`,
        );

        if (file?.length && file[0].id) {
          const response = await fetch(
            `${GOOGLE_DRIVE_API}/${file[0].id}`,
            this.driveGetRequestHead(),
          );
          const data = await response.json();
          return resolve(data);
        }
        this.debugLog(`getFile: ${name} not found`);
        return resolve(null);
      } catch (error) {
        return reject(new Error(error as string));
      }
    });
  }
  /**
   * retrieves a file from the drive
   * @param name
   * @param parentId
   * @param alt
   * @returns the file Promise<GoogleFolderMeta | null>
   */
  private async driveGetFileData(fileId: string): Promise<Blob | null> {
    return new Promise(async (resolve, reject) => {
      try {
        const response = await fetch(
          `${GOOGLE_DRIVE_API}/${fileId}?alt=media`,
          this.driveGetRequestHead(),
        );

        const data = await response.blob();
        return resolve(data);
      } catch (error) {
        return reject(new Error(error as string));
      }
    });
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
    mimeType: string,
    file: Blob,
    parents: string[],
  ): Promise<string> {
    this.debugLog("writeFile", name, mimeType, parents.join(", "));
    return new Promise(async (resolve, reject) => {
      try {
        const metadata = {
          name,
          mimeType,
          parents,
        };
        const fileRecord = await this.driveFileCreate(metadata);

        const fileId = fileRecord.id;
        await this.updateFile(fileId, mimeType, file);
        this.debugLog("✅ writeFile ", name, fileRecord);
        return resolve(fileId || "");
      } catch (err) {
        console.log("write error", err);
        return reject(new Error(err as string));
      }
    });
  }

  /**
   * updates as existing file
   * @param fileId The unique Google Drive file identifier
   * @param mimeType
   * @param file Blob
   * @param parents list of the unique Google Drive folder identifier
   * @returns The unique Google Drive file identifier
   */
  private async updateFile(
    fileId: string,
    contentType: string,
    file: Blob,
  ): Promise<string> {
    this.debugLog("updateFile", fileId, contentType);
    return new Promise(async (resolve, reject) => {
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
            contentType +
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
          return resolve(fileId || "");
        };
        reader.readAsDataURL(file);
      } catch (err) {
        console.log("update error", err);
        return reject(new Error(err as string));
      }
    });
  }
  /**
   * Download a text file
   * @param fileId  The unique Google Drive file identifier
   * @returns the content of the file a string
   */
  public async readTextFile(fileId: string): Promise<string> {
    return new Promise<string>(async (resolve, reject) => {
      try {
        // 1. Request the file content using alt: 'media'

        const response = await this.driveGetFileData(fileId);
        const data = response?.text();
        return resolve(data || "");
      } catch (error: any) {
        reject(new Error(`Google Drive read failure: ${error.message}`));
      }
    });
  }
  /**
   * Downloads and parses a JSON file from Google Drive by its unique File ID.
   * @param fileId The unique Google Drive file identifier
   * @returns the content of the file as JSON
   */
  public async readJsonFile<T>(fileId: string): Promise<T> {
    try {
      // 2. Consume the stream and assemble the string chunks
      return new Promise<T>(async (resolve, reject) => {
        try {
          // 3. Parse and return the completed string as the typed object
          const parsedData = JSON.parse(await this.readTextFile(fileId)) as T;
          return resolve(parsedData);
        } catch (parseError) {
          return reject(
            new Error(
              `File downloaded, but failed to parse as valid JSON: ${(parseError as Error).message}`,
            ),
          );
        }
      });
    } catch (error: any) {
      throw new Error(`Google Drive read failure: ${error.message}`);
    }
  }

  /**
   * retrieve the speaker meta data from the path provided
   * @param path
   * @returns Speaker Meta and The unique Google Drive file identifier
   */

  async getSpeakerMetaData(path: string): Promise<[AudioMetadata[], string]> {
    return new Promise(async (resolve, reject) => {
      try {
        const metaFolderInfo = this.getOrCreateFolder(
          MAIN_FOLDERS.METADATA_FOLDER,
          this.rootFolderId,
        );

        const file = await this.driveGetFileMeta(
          path,
          (await metaFolderInfo).id,
        );
        console.log("got file", await file);
        if (file && file.id)
          return resolve([
            await this.readJsonFile<AudioMetadata[]>(file.id),
            file.id,
          ]);
      } catch (err) {
        this.debugLog("ERROR getSpeakerMetaData " + path + "\n\n" + err);
        return reject(new Error("Getting speaker data:\n" + err));
      }
      return resolve([[], ""]);
    });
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
        mimeType,
        new Blob([JSON.stringify(speakerRecord)], {
          type: mimeType,
        }),
        [(await metaFolderInfo).id],
      );
    }
    return this.updateFile(
      metaFileID,
      mimeType,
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
    //check session and relogin
    try {
      const status = await this.healthCheck();
      if (!status.ok) await this.reAuthenticate();
    } catch (err) {
      await this.reAuthenticate();
    }

    return new Promise(async (resolve, reject) => {
      try {
        const { audioData, ...metadata } = clip;

        const targetFolderId = await this.getOrCreateSentenceFolder(
          metadata.sentenceId,
        );

        try {
          const fileIDstr = await Promise.allSettled([
            this.writeFile(`${metadata.clipId}.wav`, "audio/wav", audioData, [
              targetFolderId,
            ]),
            this.saveSpeakerMetaData(this.speakerMetadataPath(clip), [
              metadata,
            ]),
          ]);
          console.log("saved ", fileIDstr);
        } catch (error) {
          throw Error(error as string);
        }
        this.debugLog("✅ saveRecording ", metadata);
        return resolve();
      } catch (error) {
        return reject(new Error(error as string));
      }
    });
  }

  // Stubs for your interface compliance
  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    this.debugLog("saveRecording", clips);
    //check session and relogin
    try {
      const status = await this.healthCheck();
      if (!status.ok) await this.reAuthenticate();
    } catch (err) {
      await this.reAuthenticate();
    }
    return new Promise(async (resolve, reject) => {
      try {
        const subFolder = await this.getOrCreateSentenceFolder(
          clips[0].speakerId,
        );
        //save all the audio
        const saveAudios = clips.map(async (clip) => {
          return this.writeFile(
            `${clip.clipId}.wav`,
            "audio/wav",
            clip.audioData,
            [subFolder],
          );
        });
        const metadata = clips.map<AudioMetadata>(
          ({ audioData, ...metadata }) => metadata,
        );
        const metaFilename = this.speakerMetadataPath(clips[0]);

        await Promise.allSettled([
          ...saveAudios,
          this.saveSpeakerMetaData(metaFilename, metadata),
        ]);
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  }
  /**
   * check API connection viability
   * @returns the Health Status {ok:boolean, message:string}
   */
  async healthCheck(): Promise<HealthStatus> {
    return new Promise(async (resolve, reject) => {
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
          console.log(this.userInfo);
          window.sessionStorage.setItem("user", JSON.stringify(this.userInfo));
        }
        return resolve({
          ok: response.ok,
          message: response.ok
            ? "✅ Connected to Google Drive"
            : `❌ Google API returned status ${response.status}`,
        });
      } catch (e) {
        return reject({
          ok: false,
          message: "  ❌ not connected to Google Drive \n" + e,
        });
      }
    });
  }

  /**
   * created a folder under recordings with the sentence id  provided
   * the path will be {project_folder}/recordings/{sentence_id}/
   * @param sentenceId
   * @returns fileId
   */
  private async getOrCreateSentenceFolder(sentenceId: string): Promise<string> {
    //check session and relogin
    try {
      this.debugLog("Check session");
      const status = await this.healthCheck();
      if (!status.ok) await this.reAuthenticate();
    } catch (err) {
      await this.reAuthenticate();
    }
    return new Promise(async (resolve, reject) => {
      try {
        this.debugLog("getOrCreateSentenceFolder", sentenceId);
        const recordingFolder = await this.getOrCreateFolder(
          MAIN_FOLDERS.RECORDINGS_FOLDER,
          this.rootFolderId,
        );

        const folder = await this.getOrCreateFolder(
          sentenceId,
          recordingFolder.id,
        );
        return resolve(folder.id);
      } catch (err) {
        this.debugLog("error creating recording sentence folder", err);
        return reject(new Error(err as string));
      }
    });
  }
}
