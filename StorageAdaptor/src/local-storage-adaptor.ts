import {
  type ClipRecord,
  type HealthStatus,
  type StorageAdaptor,
  type AudioMetadata,
  toAudioMetadata,
} from "./types";

export interface UploadFailure {
  metadata: AudioMetadata;
  operation: "saveRecording" | "batchSaveRecordings";
  firstFailedAt: Date;
  lastFailedAt: Date;
  failureCount: number;
  retryCount: number;
  lastErrorMessage: string;
  succeededAt?: Date;
}

type SaveRecordingOnly = Pick<StorageAdaptor, "saveRecording">;

export interface FileStat {
  size: number;
  lastModified: number;
  name: string;
}

type ConnectionState =
  | { status: "uninitialized" }
  | { status: "pending"; promise: Promise<FileSystemDirectoryHandle> }
  | { status: "connected"; value: FileSystemDirectoryHandle }
  | { status: "rejected"; error: unknown };

// maximum number of attempts to re-upload a single file
const maxRetries = 5;

/**
 * LocalStorageAdaptor an implementation of the StorageAdaptor
 * that stores data on the user's local disk.
 */
export class LocalStorageAdaptor implements StorageAdaptor {
  private driver = new LocalDriver();

  private wavPath = (clip: AudioMetadata) =>
    `recordings/${clip.sentenceId}/${clip.clipId}.wav`;

  private metadataPath = (clip: AudioMetadata) =>
    `metadata/clips-${clip.speakerId}.json`;

  private failuresPath = "metadata/upload-failures.json";

  /**
   * saveRecordings saves the audio file and the audio's metadata.
   */
  async saveRecording(clip: ClipRecord) {
    this.driver.init();

    const metadataPath = this.metadataPath(clip);
    const metadataDB = await this.loadMetadata(metadataPath);
    const metadata = toAudioMetadata(clip);

    metadataDB.push(metadata);

    await this.driver.write(this.wavPath(clip), clip.audioData).then(() =>
      // only save the metadata if the audio was successfully saved.
      this.saveMetadata(metadataPath, metadataDB),
    );
  }

  /**
   * batchSaveRecordings saves multiple clips to the storage backend.
   */
  async batchSaveRecordings(clips: ClipRecord[]) {
    if (clips.length === 0) {
      return;
    }

    this.driver.init();

    const metadataPath = this.metadataPath(clips[0]);
    const metadataDB = await this.loadMetadata(metadataPath);

    const uploadClips = clips.map(async (clip) =>
      this.driver.write(this.wavPath(clip), clip.audioData),
    );

    const metadata = clips.map((c) => toAudioMetadata(c));
    metadataDB.push(...metadata);

    await Promise.all(uploadClips).then(() =>
      // only save the metadata if the audio was successfully saved.
      this.saveMetadata(metadataPath, metadataDB),
    );
  }

  /**
   * Verifies the backend's connectivity/health status.
   */
  async healthCheck(): Promise<HealthStatus> {
    const state = this.driver.getState();
    switch (state.status) {
      case "connected":
        return { ok: true };
      case "pending":
        return { ok: false, message: "Request is still pending" };
      case "rejected":
        if (
          state.error instanceof DOMException &&
          state.error.name === "AbortError"
        ) {
          return {
            ok: false,
            message: "user refused to provide access to a local directory",
          };
        }
        return { ok: false, message: String(state.error) };

      case "uninitialized":
        return { ok: false, message: "user has not initiated an upload yet" };
    }
  }

  /**
   * Appends new upload failures to the persisted failures list.
   *
   * @param failures - The upload failure entries to retry.
   */
  public async appendUploadFailures(failures: UploadFailure[]) {
    const currentFailures = await this.loadFailures(this.failuresPath);
    currentFailures.push(...failures);
    await this.saveFailures(this.failuresPath, currentFailures);
  }

  /**
   * Retries previously failed uploads by reading saved audio data and sending it
   * to the provided upload target.
   *
   * Each unsuccessful failure entry increments its retry counter before retrying.
   * On success, the entry is marked with a success timestamp. On failure, failure
   * metadata is updated with count, timestamp, and error message.
   *
   * After processing, only entries that still have not succeeded are persisted.
   *
   * @param target - The upload target used to save each recovered recording.
   */
  public async retryUploads(target: SaveRecordingOnly) {
    const currentFailures = await this.loadFailures(this.failuresPath);
    for (let i = 0; i < currentFailures.length; i++) {
      if (currentFailures[i].succeededAt) continue;
      if (currentFailures[i].retryCount >= maxRetries) continue;

      currentFailures[i].retryCount++;
      const clip = currentFailures[i].metadata;

      try {
        const audioData = await this.driver.read(this.wavPath(clip));
        await target.saveRecording({ ...clip, audioData } as ClipRecord);
        currentFailures[i].succeededAt = new Date();
      } catch (err: unknown) {
        currentFailures[i].failureCount++;
        currentFailures[i].lastFailedAt = new Date();
        currentFailures[i].lastErrorMessage =
          err instanceof Error ? err.message : String(err);
      }
    }

    await this.saveFailures(
      this.failuresPath,
      currentFailures.filter((f) => !f.succeededAt),
    );
  }

  private async loadMetadata(path: string): Promise<AudioMetadata[]> {
    if (await this.driver.stat(path)) {
      const file = await this.driver.read(path);
      return JSON.parse(await file.text());
    }

    return [];
  }

  private async saveMetadata(path: string, data: AudioMetadata[]) {
    return this.driver.write(
      path,
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
  }

  private async loadFailures(path: string): Promise<UploadFailure[]> {
    if (await this.driver.stat(path)) {
      const file = await this.driver.read(path);
      return JSON.parse(await file.text());
    }

    return [];
  }

  private async saveFailures(path: string, data: UploadFailure[]) {
    return this.driver.write(
      path,
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
  }
}

class LocalDriver {
  private state: ConnectionState = { status: "uninitialized" };

  public getState(): ConnectionState {
    return this.state;
  }

  // initializes the FileSystem API by interacting with the user, this needs
  // to occur on a user interaction in the web page.
  public async init() {
    if (this.state.status !== "uninitialized") {
      return;
    }

    this.state = {
      status: "pending",
      promise: showDirectoryPicker({
        id: "speech-recorder-local-storage",
        mode: "readwrite",
        startIn: "documents",
      }),
    };

    this.state.promise
      .then((h) => (this.state = { status: "connected", value: h }))
      .catch((e) => {
        this.state = { status: "rejected", error: e };
      });
  }

  // Recursively get a directory. If options.create==true, create directory
  // structure.
  public async getDirs(
    path: string[],
    options?: { create?: boolean },
  ): Promise<FileSystemDirectoryHandle> {
    let h = await this.getHandle();
    for (const p of path) {
      h = await h.getDirectoryHandle(p, options);
    }

    return h;
  }

  // Read the content of the source from disk.
  public async read(source: string): Promise<File> {
    const path = splitPath(source);
    const filename = path.pop()!;
    const dirHandle = await this.getDirs(path);
    const fileHandle = await dirHandle.getFileHandle(filename);
    return fileHandle.getFile();
  }

  // Write the content to the destination file.
  public async write(dest: string, content: Blob) {
    const path = splitPath(dest);
    const filename = path.pop()!;
    const dirHandle = await this.getDirs(path, { create: true });
    const fileHandle = await dirHandle.getFileHandle(filename, {
      create: true,
    });
    const writer = await fileHandle.createWritable();
    try {
      await writer.write(content);
    } finally {
      await writer.close();
    }
  }

  public async *list(
    dir?: FileSystemDirectoryHandle,
  ): AsyncGenerator<File, void, unknown> {
    const h = dir ?? (await this.getHandle());

    for await (const entry of h.values()) {
      if (entry.kind === "file") {
        yield await entry.getFile();
      } else if (entry.kind === "directory") {
        yield* this.list(entry);
      }
    }
  }

  /**
   * Retrieves file stats if it exists. Returns null if missing.
   * re-throws critical storage or permission errors.
   */
  public async stat(source: string): Promise<FileStat | null> {
    try {
      const path = splitPath(source);
      const filename = path.pop()!;
      const targetDir = await this.getDirs(path);
      const fileHandle = await targetDir.getFileHandle(filename);
      const file = await fileHandle.getFile();
      return {
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") {
        return null;
      }

      throw error;
    }
  }

  private async getHandle(): Promise<FileSystemDirectoryHandle> {
    switch (this.state.status) {
      case "connected":
        return this.state.value;
      case "pending":
        return this.state.promise;
      case "rejected":
        throw this.state.error;
      case "uninitialized":
        throw new Error("Storage is uninitialized. Please call init() first.");
    }
  }
}

function splitPath(path: string): string[] {
  const segments = path.split("/").filter(Boolean);
  if (segments.length === 0) {
    throw new Error(
      "Invalid path: You must provide at least one directory name.",
    );
  }

  return segments;
}

export const _localStorageAdaptorTest = {
  splitPath,
  LocalDriver,
};
