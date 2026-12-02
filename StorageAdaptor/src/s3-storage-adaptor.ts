import {
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  PutObjectCommand,
  type PutObjectCommandOutput,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import {
  type ClipRecord,
  type HealthStatus,
  type StorageAdaptor,
  type AudioMetadata,
  toAudioMetadata,
} from "./types";
import type { S3Config } from "./config";

/**
 * Creates a new S3 client using the provided configurations.
 */
export function newS3Client(config: S3Config): S3Client {
  let endpoint = config.endpoint;
  if (endpoint?.endsWith("/")) {
    endpoint = endpoint.slice(0, -1);
  }
  return new S3Client({
    region: config.region,
    endpoint: endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: config.accessKeyId
      ? {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        }
      : undefined,
  });
}

/**
 * S3StorageAdaptor an implementation of the StorageAdaptor
 * for AWS S3.
 */
export class S3StorageAdaptor implements StorageAdaptor {
  private wavPath = (clip: ClipRecord) =>
    `${this.prefix}/recordings/${clip.promptId}/${clip.clipId}.wav`;

  private metadataPath = (clip: ClipRecord) =>
    `${this.prefix}/metadata/clips-${clip.speakerId}.json`;

  private client: S3Client;
  private bucket: string;
  private prefix: string;

  constructor(client: S3Client, bucket: string, prefix: string) {
    this.client = client;
    this.bucket = bucket;
    this.prefix = sanitizeS3Prefix(prefix);
  }

  /**
   * saveRecordings saves the audio file and the audio's metadata to the
   * configured bucket.
   */
  async saveRecording(clip: ClipRecord) {
    const metadata = toAudioMetadata(clip);

    await this.write(this.wavPath(clip), clip.audioData).then(() =>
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
      this.write(this.wavPath(clip), clip.audioData),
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
    const command = new HeadBucketCommand({
      Bucket: this.bucket,
    });

    try {
      const resp = await this.client.send(command);
      const health: HealthStatus = { ok: resp.$metadata.httpStatusCode == 200 };
      if (!health.ok) {
        health.message = `StatusCode: ${resp.$metadata.httpStatusCode} - could not complete health check after ${resp.$metadata.attempts} attempts`;
      }
      return health;
    } catch (err) {
      return { ok: false, message: describeHealthCheckError(err, this.bucket) };
    }
  }

  /**
   * appends the clip(s) metadata to the storage
   */
  private async appendMetadata(metadata: AudioMetadata[], key: string) {
    const textContent = await this.readTextFile(key);
    const currentMetadata: AudioMetadata[] = JSON.parse(
      textContent ? textContent : "[]",
    );
    currentMetadata.push(...metadata);
    return this.write(key, JSON.stringify(currentMetadata), "application/json");
  }

  /**
   * readTextFile reads the content of the specified key as a string.
   * @param key - the key to read
   * @param mustExist - when true, throws an exception `NoSuchKey` if the key
   * does not exist
   */
  private async readTextFile(key: string, mustExist = false): Promise<string> {
    try {
      const resp = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );

      return resp.Body?.transformToString() ?? "";
    } catch (err) {
      switch (true) {
        case err instanceof NoSuchKey && !mustExist:
          return "";

        case err instanceof NoSuchKey:
          console.error(
            `Error from S3 while getting object "${key}" from "${this.bucket}". No such key exists.`,
          );
          throw err;

        case err instanceof S3ServiceException:
          console.error(
            `Error from S3 while getting object from ${this.bucket}.  ${err.name}: ${err.message}`,
          );
          throw err;
        default:
          throw err;
      }
    }
  }

  /**
   * write a low level function that writes data to the  specified key.
   * @param key - the key to create or overwrite
   * @param content - the content to store either as a string or Blob
   */
  private async write(
    key: string,
    content: string | Blob,
    contentType: string | null = null,
  ): Promise<PutObjectCommandOutput> {
    // Create the appropriate body buffer based on the type
    // of the content. We also use this information to
    // set a default mime type if it was not provided.
    let body: Uint8Array;
    switch (true) {
      case typeof content === "string":
        body = new TextEncoder().encode(content);
        if (!contentType) {
          contentType = "text/plain";
        }
        break;

      case content instanceof Blob: {
        const arrayBuffer = await content.arrayBuffer();
        body = new Uint8Array(arrayBuffer);
        if (!contentType) {
          contentType = content.type;
        }
        break;
      }

      default:
        throw new Error(`Error ${typeof content} is not supported`);
    }

    try {
      return this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    } catch (err) {
      if (err instanceof S3ServiceException) {
        console.error(
          `Error from S3 while uploading object to ${this.bucket}.  ${err.name}: ${err.message}`,
        );
      }
      throw err;
    }
  }
}

/**
 * sanitizeS3Prefix transforms the prefix to the set of allowed characters by both
 * S3 and the zip protocol.
 */
/**
 * Turns a failed HeadBucket into a readable message. HEAD responses have no
 * body, so the SDK can only report "UnknownError"; the status code says more.
 */
function describeHealthCheckError(err: unknown, bucket: string): string {
  const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata
    ?.httpStatusCode;
  switch (status) {
    case 400:
    case 401:
    case 403:
      return "authentication failed: check the access key, secret and region";
    case 404:
      return `bucket "${bucket}" not found`;
    default:
      return `${err}`;
  }
}

function sanitizeS3Prefix(prefix: string | null): string {
  if (!prefix) {
    throw new Error("prefix is required");
  }

  const sanitized = prefix
    .replace(/[^a-zA-Z0-9/\-_.]/g, "_") // sanitize list of allowed characters
    .replace(/_+/g, "_") // replace instances "__" (file__name to file_name)
    .replace(/\/+/g, "/") // replace instances "//" (file//name to file/name)
    .replace(/\/$/, "") // remove trailing / from prefix.
    .replace(/^\//, ""); // remove leading / from prefix

  if (!sanitized) {
    throw new Error(`the prefix "${prefix}" is not valid`);
  }

  return sanitized;
}

export const _s3StorageAdaptorTest = {
  sanitizeS3Prefix,
};
