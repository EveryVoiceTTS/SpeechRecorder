import type { ClipRecord, HealthStatus, StorageAdaptor } from "./types";

type AudioMetadata = Omit<ClipRecord, "audioData">;

/**
 * LocalStorageAdaptor an implementation of the StorageAdaptor
 * that stores data on the user's local disk.
 */
export class LocalStorageAdaptor implements StorageAdaptor {
  private handle: Promise<FileSystemDirectoryHandle> | null = null;

  private wavPath = async (clip: AudioMetadata) =>
    this.handle!.then((h) =>
      h.getDirectoryHandle("recordings", { create: true }),
    )
      .then((h) => h.getDirectoryHandle(clip.sentenceId, { create: true }))
      .then((h) => h.getFileHandle(`${clip.clipId}.wav`, { create: true }));

  private metadataPath = async (clip: AudioMetadata) =>
    this.handle!.then((h) =>
      h.getDirectoryHandle("metadata", { create: true }),
    ).then((h) =>
      h.getFileHandle(`clips-${clip.speakerId}.json`, { create: true }),
    );

  /**
   * saveRecordings saves the audio file and the audio's metadata.
   */
  async saveRecording(clip: ClipRecord) {
    this.initDirectoryHandle();
    const health = await this.healthCheck();
    if (!health.ok) {
      console.error(health.message);
      return;
    }

    const { audioData, ...metadata } = clip;

    // todo(swl) handle potential individual errors
    await Promise.allSettled([
      this.write(await this.wavPath(clip), clip.audioData),
      this.appendMetadata([metadata], await this.metadataPath(clip)),
    ]);
  }

  /**
   * batchSaveRecordings saves multiple clips to the storage backend.
   */
  async batchSaveRecordings(clips: ClipRecord[]) {
    this.initDirectoryHandle();
    const health = await this.healthCheck();
    if (!health.ok) {
      console.error(health.message);
      return;
    }

    const uploadClips = clips.map(async (clip) =>
      this.write(await this.wavPath(clip), clip.audioData),
    );

    const metadata = clips.map<AudioMetadata>(
      ({ audioData, ...metadata }) => metadata,
    );

    const appendMetadata = this.appendMetadata(
      metadata,
      await this.metadataPath(clips[0]),
    );

    // todo(swl) handle potential individual errors
    await Promise.allSettled([...uploadClips, appendMetadata]);
  }

  /**
   * Verifies the backend's connectivity/health status.
   */
  async healthCheck(): Promise<HealthStatus> {
    if (!this.handle) {
      return { ok: false, message: "user has not initiated an upload yet" };
    }

    try {
      await this.handle;
      return { ok: true };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return {
          ok: false,
          message: "user refused to provide access to a local directory",
        };
      }

      return { ok: false, message: String(err) };
    }
  }

  // Request a on-disk location for saving recordings and metadata.
  private async initDirectoryHandle() {
    if (this.handle) {
      return;
    }

    this.handle = showDirectoryPicker({
      id: "speech-recorder-local-storage",
      mode: "readwrite",
      startIn: "documents",
    });
  }

  private async appendMetadata(
    entries: AudioMetadata[],
    dest: FileSystemFileHandle,
  ) {
    const textContent = await this.readTextFile(dest);
    const currentMetadata: AudioMetadata[] = JSON.parse(
      textContent ? textContent : "[]",
    );
    currentMetadata.push(...entries);
    return await this.write(
      dest,
      JSON.stringify(currentMetadata),
      "application/json",
    );
  }

  /**
   * readTextFile reads the content of the specified key as a string.
   * @param source - the file to read.
   */
  private async readTextFile(source: FileSystemFileHandle): Promise<string> {
    const file = await source.getFile();
    return await file.text();
  }

  /**
   * write a low level function that writes data to the  specified key.
   * @param key - the key to create or overwrite
   * @param content - the content to store either as a string or Blob
   */
  private async write(
    dest: FileSystemFileHandle,
    content: string | Blob,
    contentType: string | null = null,
  ): Promise<void> {
    // Create the appropriate body buffer based on the type
    // of the content. We also use this information to
    // set a default mime type if it was not provided.
    let body: Blob;
    switch (true) {
      case typeof content === "string":
        if (!contentType) {
          contentType = "text/plain;charset=utf-8";
        }
        body = new Blob([content], { type: contentType });
        break;

      case content instanceof Blob:
        body = content;
        break;

      default:
        throw new Error(`Error ${typeof content} is not supported`);
    }

    let stream = await dest.createWritable();
    try {
      await stream.write(body);
    } finally {
      await stream.close();
    }
  }
}
