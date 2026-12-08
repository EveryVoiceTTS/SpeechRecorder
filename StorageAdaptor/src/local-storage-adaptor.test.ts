/**
 * @vitest-environment jsdom
 */

// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-13.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  LocalStorageAdaptor,
  _localStorageAdaptorTest as _test,
} from "./local-storage-adaptor";
import { mock } from "fsa-mock";
import { ClipRecord } from "./types";
import type { AudioMetadata } from "./types";
import type { UploadFailure } from "./local-storage-adaptor";

const sampleClip: Readonly<ClipRecord> = {
  clipId: "clip-123",
  speakerId: "speaker-456",
  audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
  durationMs: 5500,
  recordedAt: new Date(),
  sampleRate: 48000,
  promptId: "7",
  prompt: {
    id: 7,
    externalId: "ext-7",
    text: "Hello there",
    secondaryText: null,
    languageId: "lang-1",
    datasetId: "dataset-1",
    categoryId: null,
  },
};

/** The per-clip JSON a saved clip left on the "device". */
function savedMetadata(root: string, clipId: string) {
  const path = `${root}/recordings/7/${clipId}.json`;
  return JSON.parse(new TextDecoder().decode(mock.contents(path)));
}

describe("LocalStorageAdaptor", () => {
  const VIRTUAL_ROOT = "root";
  let adaptor: LocalStorageAdaptor;

  beforeEach(() => {
    mock.install();
    mock.makeDir(VIRTUAL_ROOT);
    adaptor = new LocalStorageAdaptor();
  });

  afterEach(() => {
    mock.uninstall();
  });

  it("should fail a healthCheck if user has not interacted with the storage object", async () => {
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(false);
  });

  it("should fail healthCheck if directory picker throws an error", async () => {
    mock.onDirectoryPicker(() => undefined);

    try {
      await adaptor.saveRecording(sampleClip);
    } catch {
      // Expected exception: ignore and fall through
    }

    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(false);
  });

  it("should save a recording and its per-clip JSON", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.saveRecording(sampleClip);
    expect(spy).toHaveBeenCalledTimes(1);

    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);

    // Validate WAV data content
    const wavBuffer = mock.contents(
      `${VIRTUAL_ROOT}/recordings/7/clip-123.wav`,
    );
    expect(new TextDecoder().decode(wavBuffer)).toBe("dummy-wav-data");

    // The same JSON the storage broker writes (2026-12-08: it used to be one
    // metadata/clips-<speaker>.json list per speaker).
    expect(savedMetadata(VIRTUAL_ROOT, "clip-123")).toEqual({
      schema_version: 1,
      clip_id: "clip-123",
      audio_file: "clip-123.wav",
      audio_format: "WAV, 16-bit PCM, mono",
      prompt_id: 7,
      prompt_external_id: "ext-7",
      text_shown: "Hello there",
      secondary_text_shown: null,
      language_id: "lang-1",
      dataset_id: "dataset-1",
      category_id: null,
      speaker_id: "speaker-456",
      recorded_at: sampleClip.recordedAt.toISOString(),
      duration_ms: 5500,
      sample_rate: 48000,
    });
    expect(mock.exists(`${VIRTUAL_ROOT}/metadata`)).toBe(false);
  });

  it("should return early and perform no actions if clips array is empty", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.batchSaveRecordings([]);
    expect(spy).toHaveBeenCalledTimes(0);
  });

  it("should save each clip of a batch with its own JSON", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.batchSaveRecordings([
      sampleClip,
      { ...sampleClip, clipId: "clip-456" },
    ]);

    expect(spy).toHaveBeenCalledTimes(1);
    for (const clipId of ["clip-123", "clip-456"]) {
      expect(mock.isFile(`${VIRTUAL_ROOT}/recordings/7/${clipId}.wav`)).toBe(
        true,
      );
      expect(savedMetadata(VIRTUAL_ROOT, clipId).clip_id).toBe(clipId);
    }
  });

  it("should overwrite a clip's files when it is saved again", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);

    // A resubmitted batch saves the same clips again.
    await adaptor.saveRecording(sampleClip);
    await adaptor.saveRecording({ ...sampleClip, durationMs: 6000 });

    expect(savedMetadata(VIRTUAL_ROOT, "clip-123").duration_ms).toBe(6000);
  });
});

describe("splitPath", () => {
  it("should throw an error if there are no sub-paths", () => {
    expect(() => _test.splitPath("")).toThrow();
  });

  it("should split a string on `/`", () => {
    const got = _test.splitPath("a/file/path");
    expect(got).toEqual(["a", "file", "path"]);
  });
});

describe("LocalDriver Unit Tests", () => {
  let driver: InstanceType<typeof _test.LocalDriver>;
  const VIRTUAL_ROOT = "root";

  beforeEach(() => {
    mock.install();

    // Always provision the mock root directory so fsa-mock doesn't throw a NotFoundError
    mock.makeDir(VIRTUAL_ROOT);
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);

    driver = new _test.LocalDriver();
  });

  afterEach(() => {
    mock.uninstall();
    vi.restoreAllMocks();
  });

  describe("Lifecycle & Initialization", () => {
    it("should start in an uninitialized state", () => {
      expect(driver.getState().status).toBe("uninitialized");
    });

    it("should throw an error if file actions are run before init()", async () => {
      await expect(driver.read("notes.txt")).rejects.toThrow(
        "Storage is uninitialized. Please call init() first.",
      );
    });

    it("should successfully connect state after init() resolves", async () => {
      driver.init();
      const state = driver.getState();
      expect(state.status).toBe("pending");

      if (state.status === "pending") {
        await state.promise;
      }

      expect(driver.getState().status).toBe("connected");
    });
  });

  describe("File System Operations", () => {
    beforeEach(async () => {
      await driver.init();
    });

    it("should write a blob to a file and read it back matching contents", async () => {
      const payload = new Blob(["hello universe"], { type: "text/plain" });
      const filePath = "documents/work/hello.txt";

      await driver.write(filePath, payload);

      // Verify the mock system explicitly captured the file layout
      expect(mock.isFile(`${VIRTUAL_ROOT}/${filePath}`)).toBe(true);

      // Verify reading back using the driver produces accurate data
      const file = await driver.read(filePath);
      const text = await file.text();
      expect(text).toBe("hello universe");
    });

    it("should get metadata stats for a file, or return null if missing", async () => {
      const payload = new Blob(["abc"]);
      await driver.write("test.dat", payload);

      const stat = await driver.stat("test.dat");
      expect(stat).not.toBeNull();
      expect(stat?.name).toBe("test.dat");
      expect(stat?.size).toBe(3);

      const missingStat = await driver.stat("non-existent-file.log");
      expect(missingStat).toBeNull();
    });

    it("should explicitly call createWritable when a write action occurs", async () => {
      const createWritableSpy = vi.spyOn(
        window.FileSystemFileHandle.prototype,
        "createWritable",
      );

      const payload = new Blob(["spy track"]);
      await driver.write("tracked.txt", payload);

      expect(createWritableSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("Public Async Generator: list()", () => {
    beforeEach(async () => {
      await driver.init();
    });

    it("should recursively discover and collect all files down the hierarchy tree", async () => {
      // Setup file fixtures using fsa-mock primitives directly inside virtual storage
      mock.createFile(`${VIRTUAL_ROOT}/file1.txt`);
      mock.createFile(`${VIRTUAL_ROOT}/subfolder/file2.txt`);
      mock.createFile(`${VIRTUAL_ROOT}/subfolder/deep/file3.txt`);

      // Consume the async generator array output
      const foundFiles: File[] = [];
      for await (const file of driver.list()) {
        foundFiles.push(file);
      }

      // Assert the total file count found recursively
      expect(foundFiles).toHaveLength(3);

      // Ensure every record collected qualifies as a valid File object representation
      expect(foundFiles.every((f) => f instanceof File)).toBe(true);

      // Validate filenames inside the collection array matching targets regardless of sequence order
      const fileNames = foundFiles.map((f) => f.name);
      expect(fileNames).toEqual(
        expect.arrayContaining(["file1.txt", "file2.txt", "file3.txt"]),
      );
    });

    it("should return an empty collection loop if the directory contains no files", async () => {
      mock.makeDir(`${VIRTUAL_ROOT}/empty_subfolder`);

      const subfolderHandle = await driver.getDirs(["empty_subfolder"]);

      const foundFiles: File[] = [];
      for await (const file of driver.list(subfolderHandle)) {
        foundFiles.push(file);
      }

      expect(foundFiles).toHaveLength(0);
    });
  });
});

describe("LocalStorageAdaptor upload failure tracking", () => {
  const VIRTUAL_ROOT = "root";
  let adaptor: LocalStorageAdaptor;

  const baseMetadata: AudioMetadata = {
    clipId: "clip-123",
    speakerId: "speaker-456",
    durationMs: 5500,
    recordedAt: new Date(),
    sampleRate: 48000,
    promptId: "7",
    prompt: sampleClip.prompt,
  };

  const makeFailure = (
    overrides: Partial<UploadFailure> = {},
  ): UploadFailure => ({
    metadata: baseMetadata,
    operation: "saveRecording",
    firstFailedAt: new Date("2026-01-01T00:00:00.000Z"),
    lastFailedAt: new Date("2026-01-01T00:00:00.000Z"),
    failureCount: 1,
    retryCount: 0,
    lastErrorMessage: "secondary unavailable",
    ...overrides,
  });

  beforeEach(() => {
    mock.install();
    mock.makeDir(VIRTUAL_ROOT);
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    adaptor = new LocalStorageAdaptor();
  });

  afterEach(() => {
    mock.uninstall();
    vi.restoreAllMocks();
  });

  it("appendUploadFailures should create and append failures in metadata/upload-failures.json", async () => {
    const f1 = makeFailure({ metadata: { ...baseMetadata, clipId: "clip-1" } });
    const f2 = makeFailure({ metadata: { ...baseMetadata, clipId: "clip-2" } });

    await adaptor.saveRecording({
      ...sampleClip,
      clipId: "clip-1",
    });

    await adaptor.appendUploadFailures([f1]);
    await adaptor.appendUploadFailures([f2]);

    expect(mock.isFile(`${VIRTUAL_ROOT}/metadata/upload-failures.json`)).toBe(
      true,
    );

    const failuresBuffer = mock.contents(
      `${VIRTUAL_ROOT}/metadata/upload-failures.json`,
    );

    const failuresText = new TextDecoder().decode(failuresBuffer);
    const failures = JSON.parse(failuresText);

    expect(failures).toHaveLength(2);
    expect(failures[0].metadata.clipId).toBe("clip-1");
    expect(failures[1].metadata.clipId).toBe("clip-2");
  });

  it("retryUploads should replay pending uploads and remove successful entries", async () => {
    const clip = { ...sampleClip, clipId: "clip-retry-ok" };

    // Ensure local wav exists for retry source
    await adaptor.saveRecording(clip);

    const failure = makeFailure({
      metadata: {
        clipId: clip.clipId,
        speakerId: clip.speakerId,
        durationMs: clip.durationMs,
        recordedAt: clip.recordedAt,
        sampleRate: clip.sampleRate,
        promptId: clip.promptId,
        prompt: clip.prompt,
      },
    });

    await adaptor.appendUploadFailures([failure]);

    const saveRecording = vi.fn().mockResolvedValue(undefined);

    await adaptor.retryUploads({ saveRecording });

    expect(saveRecording).toHaveBeenCalledTimes(1);
    expect(saveRecording).toHaveBeenCalledWith(
      expect.objectContaining({
        clipId: clip.clipId,
        speakerId: clip.speakerId,
        promptId: clip.promptId,
      }),
    );

    const failuresBuffer = mock.contents(
      `${VIRTUAL_ROOT}/metadata/upload-failures.json`,
    );
    const failuresText = new TextDecoder().decode(failuresBuffer);
    const failures = JSON.parse(failuresText);

    expect(failures).toHaveLength(0);
  });

  it("retryUploads should keep failed entries and update retry/failure fields", async () => {
    const clip = { ...sampleClip, clipId: "clip-retry-fail" };

    // Ensure local wav exists for retry source
    await adaptor.saveRecording(clip);

    const failure = makeFailure({
      metadata: {
        clipId: clip.clipId,
        speakerId: clip.speakerId,
        durationMs: clip.durationMs,
        recordedAt: clip.recordedAt,
        sampleRate: clip.sampleRate,
        promptId: clip.promptId,
        prompt: clip.prompt,
      },
      failureCount: 2,
      retryCount: 1,
      lastErrorMessage: "old error",
    });

    await adaptor.appendUploadFailures([failure]);

    const saveRecording = vi
      .fn()
      .mockRejectedValue(new Error("still unavailable"));

    await adaptor.retryUploads({ saveRecording });

    expect(saveRecording).toHaveBeenCalledTimes(1);

    const failuresBuffer = mock.contents(
      `${VIRTUAL_ROOT}/metadata/upload-failures.json`,
    );
    const failuresText = new TextDecoder().decode(failuresBuffer);
    const failures = JSON.parse(failuresText);

    expect(failures).toHaveLength(1);
    expect(failures[0].metadata.clipId).toBe("clip-retry-fail");
    expect(failures[0].retryCount).toBe(2); // incremented
    expect(failures[0].failureCount).toBe(3); // incremented
    expect(failures[0].lastErrorMessage).toBe("still unavailable");
    expect(failures[0].succeededAt).toBeUndefined();
  });
});
