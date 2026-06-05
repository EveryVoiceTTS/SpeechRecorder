import type {
  ClipRecord,
  HealthStatus,
  S3Config,
  StorageAdaptor,
  AudioMetadata,
  GoogleDriveConfig,
} from "./types";
import { MAIN_FOLDERS } from "./types";

const GOOGLE_DRIVE_API = "https://www.googleapis.com/drive/v3/files";
type GoogleFolderMeta = {
  name: string;
  id: string;
  parents?: string[] | null;
};
type GooglePermission = {
  role: string;
};

type GoogleCreateBody = {
  fields: string;
  requestBody: {
    name: string;
    mimeType: string;
    parents?: string[];
  };
  body?: any;
};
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

  private speakerMetadataPath = (clip: ClipRecord) =>
    `clips-${clip.speakerId}.json`;

  /**
   * Use the GoogleAuthService to get the refresh token
   * @param driveConfig project configuration
   * @param accessToken valid access token for the Oauth Credentials
   * @param printDebug optional flag to enter verbose mode
   */
  constructor(
    private driveConfig: GoogleDriveConfig,
    private accessToken: string,
    private printDebug: boolean = false,
  ) {}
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
  private drivePostRequestHead(body: any): RequestInit {
    return {
      method: "POST",
      headers: { Authorization: `Bearer ${this.accessToken}` },
      body: body,
    };
  }

  private async driveFilesList(query: string): Promise<GoogleFolderMeta[]> {
    return new Promise(async (resolve, reject) => {
      try {
        const listResponse = await fetch(
          `${GOOGLE_DRIVE_API}?q=${encodeURIComponent(query)}`,
          this.driveGetRequestHead(),
        );
        const listData = await listResponse.json();
        return resolve((listData.list as GoogleFolderMeta[]) || []);
      } catch (error) {
        reject(error);
      }
    });
  }

  private async driveFileCreate(payload: any): Promise<GoogleFolderMeta> {
    return new Promise(async (resolve, reject) => {
      try {
        const createResponse = await fetch(
          `${GOOGLE_DRIVE_API}`,
          this.drivePostRequestHead(payload),
        );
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
        const rootFolder = await this.getOrCreateFolder(
          this.driveConfig.folderName,
        );
        this.rootFolderId = rootFolder.id!;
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
    mimeType: string,
    file: Blob,
  ): Promise<string> {
    this.debugLog("updateFile", fileId, mimeType);
    return new Promise(async (resolve, reject) => {
      try {
        const upload = await fetch(
          `${GOOGLE_DRIVE_API}/${fileId}?uploadType=media`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${this.accessToken}`,
              "Content-Type": mimeType,
            },
            body: file,
          },
        );

        const id = (await upload.json()).id;

        this.debugLog("✅ updateFile ", fileId);
        return resolve(id || "");
      } catch (err) {
        console.log("write error", err);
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
    let speakerRecord: AudioMetadata[] = metaInfo[0];
    const metaFileID: string = metaInfo[1];
    speakerRecord.concat(metadata);
    //decide if this is a new file or it is an update
    if (metaFileID === "") {
      //is a new file
      const metaFolderInfo = this.getOrCreateFolder(
        MAIN_FOLDERS.METADATA_FOLDER,
        this.rootFolderId,
      );
      return this.writeFile(
        path,
        "application/json",
        new Blob([JSON.stringify(speakerRecord)], {
          type: "application/json",
        }),
        [(await metaFolderInfo).id],
      );
    }
    return this.updateFile(
      metaFileID,
      "application/json",
      new Blob([JSON.stringify(speakerRecord)], {
        type: "application/json",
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
    /* Loop saveRecording or run Promise.all */
    this.debugLog("saveRecording", clips);
    return new Promise(async (resolve, reject) => {
      try {
        //save all the audio
        const saveAudios = clips.map(async (clip) => {
          return this.writeFile(
            `${clip.clipId}.wav`,
            "audio/wav",
            clip.audioData,
            [await this.getOrCreateSentenceFolder(clip.speakerId)],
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
