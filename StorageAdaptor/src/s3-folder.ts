import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  type PutObjectCommandOutput,
  S3Client,
  type S3ClientConfig,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/*
 * A folder (prefix) in an S3 bucket: the S3 code the storage broker's S3
 * backend (supabase/functions/storage/backends/s3.ts) uses. Written for the
 * browser's S3StorageAdaptor, and moved here (2026-12-02) so the broker could
 * use it. The browser adaptor was removed on 2026-12-08, once the app saved
 * only through the broker.
 *
 * It imports nothing from this package, so the broker (Deno) can load it on
 * its own by its path.
 */

/** What newS3Client needs. */
export interface S3ClientSettings {
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
  /**
   * How requests are sent; the SDK's default otherwise. The storage broker
   * passes a fetch-based handler (see backends/s3.ts).
   */
  requestHandler?: S3ClientConfig["requestHandler"];
}

/**
 * Creates a new S3 client using the provided configurations.
 */
export function newS3Client(config: S3ClientSettings): S3Client {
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
          secretAccessKey: config.secretAccessKey ?? "",
        }
      : undefined,
    // Only add checksums where S3 requires them (added 2026-12-02): the SDK's
    // default adds them everywhere, which some S3-compatible services reject,
    // and they would tie a presigned upload link to the file's exact bytes.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: config.requestHandler,
  });
}

export class S3Folder {
  readonly prefix: string;

  constructor(
    readonly client: S3Client,
    readonly bucket: string,
    prefix: string,
  ) {
    this.prefix = sanitizeS3Prefix(prefix);
  }

  /** The object key for a path in this folder, e.g. "recordings/12/a.wav". */
  key(path: string): string {
    const relative = path.replace(/^\/+|\/+$/g, "");
    return relative ? `${this.prefix}/${relative}` : this.prefix;
  }

  /**
   * Verifies the backend's connectivity/health status.
   */
  async health(): Promise<{ ok: boolean; message?: string }> {
    const command = new HeadBucketCommand({
      Bucket: this.bucket,
    });

    try {
      const resp = await this.client.send(command);
      const health: { ok: boolean; message?: string } = {
        ok: resp.$metadata.httpStatusCode == 200,
      };
      if (!health.ok) {
        health.message = `StatusCode: ${resp.$metadata.httpStatusCode} - could not complete health check after ${resp.$metadata.attempts} attempts`;
      }
      return health;
    } catch (err) {
      return { ok: false, message: describeHealthCheckError(err, this.bucket) };
    }
  }

  /**
   * readTextFile reads the content of the specified key as a string.
   * @param key - the key to read
   * @param mustExist - when true, throws an exception `NoSuchKey` if the key
   * does not exist
   */
  async readTextFile(key: string, mustExist = false): Promise<string> {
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
  async write(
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
      // Awaited here so a failure is caught and logged below (2026-12-02: it
      // used to return the promise, so the catch never ran).
      return await this.client.send(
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

  // --- For the storage broker (added 2026-12-02) ---
  // Paths below are relative to the folder, as the broker names them.

  /** Whether the file at `path` exists. */
  async exists(path: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: this.key(path) }),
      );
      return true;
    } catch (err) {
      if (statusOf(err) === 404) return false;
      throw err;
    }
  }

  /** A presigned link the browser can PUT one file to, for `seconds`. */
  uploadLink(path: string, contentType: string, seconds: number) {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: this.key(path),
        ContentType: contentType,
      }),
      { expiresIn: seconds },
    );
  }

  /**
   * A presigned link to read one file, for `seconds`. It doesn't check the
   * file exists (see `exists`). `downloadName` asks the browser to save it
   * under that name.
   */
  readLink(path: string, seconds: number, downloadName?: string) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: this.key(path),
        ResponseContentDisposition: downloadName
          ? `attachment; filename="${downloadName}"`
          : undefined,
      }),
      { expiresIn: seconds },
    );
  }

  /** The names of the files and folders directly in the folder at `path`. */
  async list(path: string): Promise<string[]> {
    const prefix = `${this.key(path)}/`;
    const names: string[] = [];
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          Delimiter: "/",
          ContinuationToken: token,
        }),
      );
      for (const folder of page.CommonPrefixes ?? []) {
        names.push(folder.Prefix!.slice(prefix.length).replace(/\/$/, ""));
      }
      for (const file of page.Contents ?? []) {
        names.push(file.Key!.slice(prefix.length));
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return names;
  }

  /** Deletes the file at `path`; a missing file is ignored. */
  async remove(path: string): Promise<void> {
    // One request per file: S3's bulk delete needs a checksum header, which
    // not every S3-compatible service handles the same way.
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: this.key(path) }),
    );
  }
}

/** The HTTP status of a failed S3 request, if it has one. */
function statusOf(err: unknown): number | undefined {
  return (err as { $metadata?: { httpStatusCode?: number } })?.$metadata
    ?.httpStatusCode;
}

/**
 * Turns a failed HeadBucket into a readable message. HEAD responses have no
 * body, so the SDK can only report "UnknownError"; the status code says more.
 */
function describeHealthCheckError(err: unknown, bucket: string): string {
  switch (statusOf(err)) {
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

/**
 * sanitizeS3Prefix transforms the prefix to the set of allowed characters by both
 * S3 and the zip protocol.
 */
export function sanitizeS3Prefix(prefix: string | null): string {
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
