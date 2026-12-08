import { beforeEach, describe, expect, it } from "vitest";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";

import { newS3Client, S3Folder } from "./s3-folder";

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
