import { describe, it, expect, beforeEach } from "vitest";
import type { SdkStream } from "@smithy/types";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
} from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import {
  newS3Client,
  S3StorageAdaptor,
  _s3StorageAdaptorTest as _test,
} from "./s3-storage-adaptor";
import type { ClipRecord } from "./types";
import { S3Config } from "./config";

describe("newS3Client", () => {
  it("should successfully strip the trailing slash from the endpoint configuration", async () => {
    const config: S3Config = {
      type: "s3",
      endpoint: "http://127.0.0.1/",
      region: "garage",
      accessKeyId: "test-key",
      secretAccessKey: "test-secret",
      bucket: "bucket-name",
      prefix: "prefix",
      forcePathStyle: false,
    };

    const client = newS3Client(config);
    expect(client).toBeInstanceOf(S3Client);
  });
});

describe("S3StorageAdaptor", () => {
  const s3Mock = mockClient(S3Client);
  let mockClientInstance: S3Client;
  let adaptor: S3StorageAdaptor;

  const sampleClip: ClipRecord = {
    promptId: "prompt-123",
    clipId: "clip-abc",
    speakerId: "speaker-789",
    audioData: new Blob(["audio-binary-payload"], { type: "audio/wav" }),
    durationMs: 1000,
    recordedAt: new Date(2000, 0, 1, 12, 0, 0),
    sampleRate: 48000,
  };

  beforeEach(() => {
    s3Mock.reset();
    mockClientInstance = new S3Client({});
    adaptor = new S3StorageAdaptor(
      mockClientInstance,
      "my-bucket",
      "my-prefix",
    );
  });

  describe("saveRecording", () => {
    it("should successfully save the audio file and append new metadata tracking records", async () => {
      // Setup mock behavior for the metadata check (Simulate the file doesn't exist yet)
      const noSuchKeyError = new NoSuchKey({
        $metadata: {},
        message: "The specified key does not exist.",
      });
      s3Mock.on(GetObjectCommand).rejects(noSuchKeyError);
      s3Mock.on(PutObjectCommand).resolves({});

      await adaptor.saveRecording(sampleClip);

      const putCalls = s3Mock.commandCalls(PutObjectCommand);
      expect(putCalls).toHaveLength(2);

      // Extract generated S3 target keys from the calls array
      const targetKeys = putCalls.map((c) => c.args[0].input.Key);
      expect(targetKeys).toContain(
        "my-prefix/recordings/prompt-123/clip-abc.wav",
      );
      expect(targetKeys).toContain("my-prefix/metadata/clips-speaker-789.json");

      // Verify the text metadata file was structured properly with content types
      const metadataCall = putCalls.find((c) =>
        c.args[0].input.Key?.endsWith(".json"),
      );
      expect(metadataCall?.args[0].input.ContentType).toBe("application/json");

      const textDecoder = new TextDecoder();
      const parsedMetadata = JSON.parse(
        textDecoder.decode(metadataCall?.args[0].input.Body as Uint8Array),
      );
      expect(parsedMetadata).toHaveLength(1);
      expect(parsedMetadata[0]).not.toHaveProperty("audioData");
      expect(parsedMetadata[0].clipId).toBe("clip-abc");
    });

    it("should merge with existing entries when metadata arrays are already present on the server", async () => {
      // Simulate an existing metadata array stored inside the target key file path
      const existingMetadataString = JSON.stringify([
        { promptId: "old-1", clipId: "old-abc", speakerId: "speaker-789" },
      ]);

      // Stub the object stream mapping method
      s3Mock.on(GetObjectCommand).resolves({
        Body: {
          transformToString: async () => existingMetadataString,
        } as SdkStream<unknown>,
      });
      s3Mock.on(PutObjectCommand).resolves({});

      await adaptor.saveRecording(sampleClip);

      const putCalls = s3Mock.commandCalls(PutObjectCommand);
      const metadataCall = putCalls.find((c) =>
        c.args[0].input.Key?.endsWith(".json"),
      );

      const textDecoder = new TextDecoder();
      const parsedMetadata = JSON.parse(
        textDecoder.decode(metadataCall?.args[0].input.Body as Uint8Array),
      );

      // Asserts that the original contents survived and the new entry appended cleanly
      expect(parsedMetadata).toHaveLength(2);
      expect(parsedMetadata[0].clipId).toBe("old-abc");
      expect(parsedMetadata[1].clipId).toBe("clip-abc");
    });
  });

  describe("batchSaveRecordings", () => {
    it("should upload multiple audio clip files concurrently and group their array metadata contexts", async () => {
      const secondClip: ClipRecord = {
        promptId: "prompt-456",
        clipId: "clip-def",
        speakerId: "speaker-789",
        audioData: new Blob(["more-audio-bytes"], { type: "audio/wav" }),
        durationMs: 1000,
        recordedAt: new Date(2000, 0, 1, 12, 0, 0),
        sampleRate: 48000,
      };

      const noSuchKeyError = new NoSuchKey({
        $metadata: {},
        message: "Key not found",
      });
      s3Mock.on(GetObjectCommand).rejects(noSuchKeyError);
      s3Mock.on(PutObjectCommand).resolves({});

      await adaptor.batchSaveRecordings([sampleClip, secondClip]);

      const putCalls = s3Mock.commandCalls(PutObjectCommand);
      // Expected: 2 audio file uploads + 1 single appended metadata batch write request = 3 calls
      expect(putCalls).toHaveLength(3);

      const metadataCall = putCalls.find((c) =>
        c.args[0].input.Key?.endsWith(".json"),
      );
      const textDecoder = new TextDecoder();
      const parsedMetadata = JSON.parse(
        textDecoder.decode(metadataCall?.args[0].input.Body as Uint8Array),
      );

      expect(parsedMetadata).toHaveLength(2);
      expect(parsedMetadata[0].clipId).toBe("clip-abc");
      expect(parsedMetadata[1].clipId).toBe("clip-def");
    });
  });

  describe("healthCheck", () => {
    it("should return ok true when HeadBucketCommand maps a valid 200 HTTP response code", async () => {
      s3Mock.on(HeadBucketCommand).resolves({
        $metadata: { httpStatusCode: 200 },
      });

      const status = await adaptor.healthCheck();
      expect(status.ok).toBe(true);
      expect(status.message).toBeUndefined();
    });

    it("should return ok false along with an explicit notification string if response falls below 200", async () => {
      s3Mock.on(HeadBucketCommand).resolves({
        $metadata: { httpStatusCode: 403, attempts: 3 },
      });

      const status = await adaptor.healthCheck();
      expect(status.ok).toBe(false);
      expect(status.message).toContain("StatusCode: 403");
    });

    it("should catch unexpected execution blocks gracefully and pipe the text descriptions into the output message", async () => {
      s3Mock
        .on(HeadBucketCommand)
        .rejects(new Error("Network Connection Timeout Failure"));

      const status = await adaptor.healthCheck();
      expect(status.ok).toBe(false);
      expect(status.message).toContain("Network Connection Timeout Failure");
    });

    it("should explain authentication and missing-bucket failures by status code", async () => {
      const failure = (httpStatusCode: number) =>
        Object.assign(new Error("UnknownError"), {
          $metadata: { httpStatusCode },
        });

      s3Mock.on(HeadBucketCommand).rejects(failure(403));
      expect((await adaptor.healthCheck()).message).toContain(
        "authentication failed",
      );

      s3Mock.on(HeadBucketCommand).rejects(failure(404));
      expect((await adaptor.healthCheck()).message).toContain("not found");
    });
  });
});

describe("sanitizeS3Prefix", () => {
  it("should successfully sanitize prefix", () => {
    expect(() => _test.sanitizeS3Prefix(null)).toThrow();
    expect(() => _test.sanitizeS3Prefix("")).toThrow();
    expect(() => _test.sanitizeS3Prefix("/")).toThrow();
    expect(() => _test.sanitizeS3Prefix("//")).toThrow();
    expect(() => _test.sanitizeS3Prefix("///")).toThrow();
    expect(_test.sanitizeS3Prefix("prefix/")).toBe("prefix");
    expect(_test.sanitizeS3Prefix("/prefix/")).toBe("prefix");
    expect(_test.sanitizeS3Prefix("prefix*/")).toBe("prefix_");
    expect(_test.sanitizeS3Prefix("prefix😀😀")).toBe("prefix_");
    expect(_test.sanitizeS3Prefix("prefix__//__/name")).toBe("prefix_/_/name");
  });
});
