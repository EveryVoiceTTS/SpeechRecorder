import type { S3Client } from "@aws-sdk/client-s3";
import {
  type ClipRecord,
  type HealthStatus,
  type StorageAdaptor,
  type AudioMetadata,
  toAudioMetadata,
} from "./types";
import { S3Folder, sanitizeS3Prefix } from "./s3-folder";

// Moved to s3-folder.ts (2026-12-02), shared with the storage broker.
export { newS3Client } from "./s3-folder";

/**
 * S3StorageAdaptor an implementation of the StorageAdaptor
 * for AWS S3.
 *
 * The S3 calls live in S3Folder (s3-folder.ts), which the storage broker's S3
 * backend uses too; this class adds the recording paths and the per-speaker
 * metadata file.
 */
export class S3StorageAdaptor implements StorageAdaptor {
  private wavPath = (clip: ClipRecord) =>
    `${this.prefix}/recordings/${clip.promptId}/${clip.clipId}.wav`;

  private metadataPath = (clip: ClipRecord) =>
    `${this.prefix}/metadata/clips-${clip.speakerId}.json`;

  private folder: S3Folder;
  private get prefix() {
    return this.folder.prefix;
  }

  constructor(client: S3Client, bucket: string, prefix: string) {
    this.folder = new S3Folder(client, bucket, prefix);
  }

  /**
   * saveRecordings saves the audio file and the audio's metadata to the
   * configured bucket.
   */
  async saveRecording(clip: ClipRecord) {
    const metadata = toAudioMetadata(clip);

    await this.folder.write(this.wavPath(clip), clip.audioData).then(() =>
      // only save the metadata if the audio was successfully saved.
      this.appendMetadata([metadata], this.metadataPath(clip)),
    );
  }

  /**
   * batchSaveRecordings saves multiple clips to the storage backend.
   */
  async batchSaveRecordings(clips: ClipRecord[]) {
    // todo(swl) - is it possible to have multiple speaker ids in a single batch
    const uploadClips = clips.map((clip) =>
      this.folder.write(this.wavPath(clip), clip.audioData),
    );

    const metadata = clips.map((c) => toAudioMetadata(c));
    await Promise.all(uploadClips).then(() =>
      // only save the metadata if the audio was successfully saved.
      this.appendMetadata(metadata, this.metadataPath(clips[0])),
    );
  }

  /**
   * Verifies the backend's connectivity/health status.
   */
  async healthCheck(): Promise<HealthStatus> {
    return this.folder.health();
  }

  /**
   * appends the clip(s) metadata to the storage
   */
  private async appendMetadata(metadata: AudioMetadata[], key: string) {
    const textContent = await this.folder.readTextFile(key);
    const currentMetadata: AudioMetadata[] = JSON.parse(
      textContent ? textContent : "[]",
    );
    currentMetadata.push(...metadata);
    return this.folder.write(
      key,
      JSON.stringify(currentMetadata),
      "application/json",
    );
  }
}

export const _s3StorageAdaptorTest = {
  sanitizeS3Prefix,
};
