/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  LocalStorageAdaptor,
  _localStorageAdaptorTest as _test,
} from "./local-storage-adaptor";
import { mock } from "fsa-mock";
import { ClipRecord } from "./types";

const sampleClip: Readonly<ClipRecord> = {
  clipId: "clip-123",
  speakerId: "speaker-456",
  audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
  durationMs: 5500,
  recordedAt: new Date(),
  sampleRate: 48000,
  sentenceId: "sentence1",
};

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

  it("should save a recording and create files within the folder structure", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.saveRecording(sampleClip);
    expect(spy).toHaveBeenCalledTimes(1);

    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);

    // Check path generation using fsa-mock's assertion tools
    expect(mock.isDir(`${VIRTUAL_ROOT}/recordings`)).toBe(true);
    expect(mock.isDir(`${VIRTUAL_ROOT}/metadata`)).toBe(true);

    expect(
      mock.isFile(
        `${VIRTUAL_ROOT}/recordings/${sampleClip.sentenceId}/clip-123.wav`,
      ),
    ).toBe(true);
    expect(mock.isFile(`${VIRTUAL_ROOT}/metadata/clips-speaker-456.json`)).toBe(
      true,
    );

    // Validate WAV data content
    const wavBuffer = mock.contents(
      `${VIRTUAL_ROOT}/recordings/${sampleClip.sentenceId}/clip-123.wav`,
    );
    const wavText = new TextDecoder().decode(wavBuffer);
    expect(wavText).toBe("dummy-wav-data");

    // Validate Metadata JSON content and strip evaluation
    const jsonBuffer = mock.contents(
      `${VIRTUAL_ROOT}/metadata/clips-speaker-456.json`,
    );
    const jsonText = new TextDecoder().decode(jsonBuffer);
    const parsed = JSON.parse(jsonText);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].clipId).toBe("clip-123");
    expect(parsed[0].speakerId).toBe("speaker-456");
    expect(parsed[0]).not.toHaveProperty("audioData");
  });

  it("should return early and perform no actions if clips array is empty", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.batchSaveRecordings([]);
    expect(spy).toHaveBeenCalledTimes(0);
  });

  it("should save a batch of recordings and create files within the folder structure", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.batchSaveRecordings([sampleClip]);

    expect(spy).toHaveBeenCalledTimes(1);
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);

    // Check path generation using fsa-mock's assertion tools
    expect(mock.isDir(`${VIRTUAL_ROOT}/recordings`)).toBe(true);
    expect(mock.isDir(`${VIRTUAL_ROOT}/metadata`)).toBe(true);

    expect(
      mock.isFile(
        `${VIRTUAL_ROOT}/recordings/${sampleClip.sentenceId}/clip-123.wav`,
      ),
    ).toBe(true);
    expect(mock.isFile(`${VIRTUAL_ROOT}/metadata/clips-speaker-456.json`)).toBe(
      true,
    );

    // Validate WAV data content
    const wavBuffer = mock.contents(
      `${VIRTUAL_ROOT}/recordings/${sampleClip.sentenceId}/clip-123.wav`,
    );
    const wavText = new TextDecoder().decode(wavBuffer);
    expect(wavText).toBe("dummy-wav-data");

    // Validate Metadata JSON content and strip evaluation
    const jsonBuffer = mock.contents(
      `${VIRTUAL_ROOT}/metadata/clips-speaker-456.json`,
    );
    const jsonText = new TextDecoder().decode(jsonBuffer);
    const parsed = JSON.parse(jsonText);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].clipId).toBe("clip-123");
    expect(parsed[0].speakerId).toBe("speaker-456");
    expect(parsed[0]).not.toHaveProperty("audioData");
  });

  it("should save multiple entries in the metadata json file", async () => {
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);
    const spy = vi.spyOn(window, "showDirectoryPicker");

    await adaptor.saveRecording(sampleClip);
    await adaptor.saveRecording({ ...sampleClip, clipId: "clip-456" });

    expect(spy).toHaveBeenCalledTimes(1);
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);

    expect(
      mock.isFile(
        `${VIRTUAL_ROOT}/recordings/${sampleClip.sentenceId}/clip-123.wav`,
      ),
    ).toBe(true);
    expect(
      mock.isFile(
        `${VIRTUAL_ROOT}/recordings/${sampleClip.sentenceId}/clip-456.wav`,
      ),
    ).toBe(true);
    expect(mock.isFile(`${VIRTUAL_ROOT}/metadata/clips-speaker-456.json`)).toBe(
      true,
    );

    // Validate Metadata JSON content and strip evaluation
    const jsonBuffer = mock.contents(
      `${VIRTUAL_ROOT}/metadata/clips-speaker-456.json`,
    );
    const jsonText = new TextDecoder().decode(jsonBuffer);
    const parsed = JSON.parse(jsonText);

    expect(parsed).toHaveLength(2);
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
