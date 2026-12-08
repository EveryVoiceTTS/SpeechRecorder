import { beforeEach, describe, expect, it } from "vitest";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";

import { newS3Client, S3Folder, sanitizeS3Prefix } from "./s3-folder";

describe("S3Folder for the broker", () => {
  const s3Mock = mockClient(S3Client);
  let folder: S3Folder;

  beforeEach(() => {
    s3Mock.reset();
    folder = new S3Folder(new S3Client({}), "my-bucket", "my-prefix");
  });

  it("names objects inside the folder", () => {
    expect(folder.key("recordings/12/a.wav")).toBe(
      "my-prefix/recordings/12/a.wav",
    );
    expect(folder.key("/metadata/")).toBe("my-prefix/metadata");
  });

  it("lists files and folders across pages", async () => {
    s3Mock
      .on(ListObjectsV2Command, { ContinuationToken: undefined })
      .resolves({
        CommonPrefixes: [{ Prefix: "my-prefix/metadata/snapshot-2026-12-01/" }],
        IsTruncated: true,
        NextContinuationToken: "page-2",
      })
      .on(ListObjectsV2Command, { ContinuationToken: "page-2" })
      .resolves({
        Contents: [{ Key: "my-prefix/metadata/README.txt" }],
        IsTruncated: false,
      });

    expect(await folder.list("metadata")).toEqual([
      "snapshot-2026-12-01",
      "README.txt",
    ]);
    expect(
      s3Mock.commandCalls(ListObjectsV2Command)[0].args[0].input,
    ).toMatchObject({ Prefix: "my-prefix/metadata/", Delimiter: "/" });
  });

  it("says whether a file exists", async () => {
    const notFound = new S3ServiceException({
      name: "NotFound",
      $fault: "client",
      $metadata: { httpStatusCode: 404 },
    });
    s3Mock
      .on(HeadObjectCommand, { Key: "my-prefix/a.wav" })
      .resolves({})
      .on(HeadObjectCommand, { Key: "my-prefix/b.wav" })
      .rejects(notFound);

    expect(await folder.exists("a.wav")).toBe(true);
    expect(await folder.exists("b.wav")).toBe(false);
  });

  it("deletes a file by its key", async () => {
    s3Mock.on(DeleteObjectCommand).resolves({});
    await folder.remove("metadata/old.json");
    expect(s3Mock.commandCalls(DeleteObjectCommand)[0].args[0].input.Key).toBe(
      "my-prefix/metadata/old.json",
    );
  });
});

describe("S3Folder presigned links", () => {
  // Signing happens locally, so a real client with made-up keys is enough.
  const folder = new S3Folder(
    newS3Client({
      region: "us-east-1",
      endpoint: "https://s3.example.org/",
      accessKeyId: "test-key",
      secretAccessKey: "test-secret",
      forcePathStyle: true,
    }),
    "my-bucket",
    "my-prefix",
  );

  it("signs an upload link for one file, without a checksum", async () => {
    const link = new URL(
      await folder.uploadLink("recordings/12/a.wav", "audio/wav", 600),
    );
    expect(link.origin + link.pathname).toBe(
      "https://s3.example.org/my-bucket/my-prefix/recordings/12/a.wav",
    );
    expect(link.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(link.searchParams.get("X-Amz-Signature")).toBeTruthy();
    // A checksum would tie the link to particular bytes; see newS3Client.
    expect(link.searchParams.get("x-amz-checksum-crc32")).toBeNull();
    expect(link.searchParams.get("x-amz-sdk-checksum-algorithm")).toBeNull();
  });

  it("signs a read link that can name the download", async () => {
    const link = new URL(
      await folder.readLink("exports/x/README.txt", 300, "README.txt"),
    );
    expect(link.searchParams.get("response-content-disposition")).toBe(
      'attachment; filename="README.txt"',
    );
  });
});

// The tests below came from S3StorageAdaptor's tests (by Delasie), moved here
// with the code they cover on 2026-12-08, when the browser adaptor was removed.

describe("newS3Client", () => {
  it("should successfully strip the trailing slash from the endpoint configuration", () => {
    const client = newS3Client({
      endpoint: "http://127.0.0.1/",
      region: "garage",
      accessKeyId: "test-key",
      secretAccessKey: "test-secret",
      forcePathStyle: false,
    });
    expect(client).toBeInstanceOf(S3Client);
  });
});

describe("S3Folder reads and writes", () => {
  const s3Mock = mockClient(S3Client);
  let folder: S3Folder;

  beforeEach(() => {
    s3Mock.reset();
    folder = new S3Folder(new S3Client({}), "my-bucket", "my-prefix");
  });

  it("writes text and audio with the right content types", async () => {
    s3Mock.on(PutObjectCommand).resolves({});
    await folder.write("my-prefix/a.json", "{}", "application/json");
    await folder.write("my-prefix/b.txt", "hello");
    await folder.write(
      "my-prefix/c.wav",
      new Blob(["audio"], { type: "audio/wav" }),
    );

    const inputs = s3Mock
      .commandCalls(PutObjectCommand)
      .map((call) => call.args[0].input);
    expect(inputs.map((input) => [input.Key, input.ContentType])).toEqual([
      ["my-prefix/a.json", "application/json"],
      ["my-prefix/b.txt", "text/plain"],
      ["my-prefix/c.wav", "audio/wav"],
    ]);
    expect(inputs.every((input) => input.Bucket === "my-bucket")).toBe(true);
  });

  it("passes a failed write on", async () => {
    s3Mock.on(PutObjectCommand).rejects(new Error("Access Denied"));
    await expect(folder.write("my-prefix/a.json", "{}")).rejects.toThrow(
      "Access Denied",
    );
  });

  it("reads a missing file as empty text, unless it must exist", async () => {
    const noSuchKey = new NoSuchKey({ $metadata: {}, message: "missing" });
    s3Mock.on(GetObjectCommand).rejects(noSuchKey);

    expect(await folder.readTextFile("my-prefix/a.json")).toBe("");
    await expect(folder.readTextFile("my-prefix/a.json", true)).rejects.toBe(
      noSuchKey,
    );
  });
});

describe("S3Folder health", () => {
  const s3Mock = mockClient(S3Client);
  let folder: S3Folder;

  beforeEach(() => {
    s3Mock.reset();
    folder = new S3Folder(new S3Client({}), "my-bucket", "my-prefix");
  });

  it("should return ok true when HeadBucketCommand maps a valid 200 HTTP response code", async () => {
    s3Mock.on(HeadBucketCommand).resolves({
      $metadata: { httpStatusCode: 200 },
    });

    const status = await folder.health();
    expect(status.ok).toBe(true);
    expect(status.message).toBeUndefined();
  });

  it("should return ok false along with an explicit notification string if response falls below 200", async () => {
    s3Mock.on(HeadBucketCommand).resolves({
      $metadata: { httpStatusCode: 403, attempts: 3 },
    });

    const status = await folder.health();
    expect(status.ok).toBe(false);
    expect(status.message).toContain("StatusCode: 403");
  });

  it("should catch unexpected execution blocks gracefully and pipe the text descriptions into the output message", async () => {
    s3Mock
      .on(HeadBucketCommand)
      .rejects(new Error("Network Connection Timeout Failure"));

    const status = await folder.health();
    expect(status.ok).toBe(false);
    expect(status.message).toContain("Network Connection Timeout Failure");
  });

  it("should explain authentication and missing-bucket failures by status code", async () => {
    const failure = (httpStatusCode: number) =>
      Object.assign(new Error("UnknownError"), {
        $metadata: { httpStatusCode },
      });

    s3Mock.on(HeadBucketCommand).rejects(failure(403));
    expect((await folder.health()).message).toContain("authentication failed");

    s3Mock.on(HeadBucketCommand).rejects(failure(404));
    expect((await folder.health()).message).toContain("not found");
  });
});

describe("sanitizeS3Prefix", () => {
  it("should successfully sanitize prefix", () => {
    expect(() => sanitizeS3Prefix(null)).toThrow();
    expect(() => sanitizeS3Prefix("")).toThrow();
    expect(() => sanitizeS3Prefix("/")).toThrow();
    expect(() => sanitizeS3Prefix("//")).toThrow();
    expect(() => sanitizeS3Prefix("///")).toThrow();
    expect(sanitizeS3Prefix("prefix/")).toBe("prefix");
    expect(sanitizeS3Prefix("/prefix/")).toBe("prefix");
    expect(sanitizeS3Prefix("prefix*/")).toBe("prefix_");
    expect(sanitizeS3Prefix("prefix😀😀")).toBe("prefix_");
    expect(sanitizeS3Prefix("prefix__//__/name")).toBe("prefix_/_/name");
  });
});
