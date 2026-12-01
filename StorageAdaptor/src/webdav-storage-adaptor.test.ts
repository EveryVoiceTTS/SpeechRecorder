import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("webdav", () => {
  const createClient = vi.fn();

  const AuthType = {
    Auto: "Auto",
    Token: "Token",
    Password: "Password",
    None: "None",
  };

  return {
    createClient,
    AuthType,
    // We only need types/values referenced by the adaptor.
    LockResponse: class {},
  };
});

import { createClient, type WebDAVClient, type FileStat } from "webdav";
import { WebDAVStorageAdaptor } from "./webdav-storage-adaptor";
import type { WebDAVConfig } from "./config";
import { ClipRecord } from "./types";
import { MAIN_FOLDERS, speakerMetadataFilename } from "./types";

function makeClip(overrides?: Partial<ClipRecord>): ClipRecord {
  return {
    promptId: "prompt-123",
    clipId: "clip-abc",
    speakerId: "speaker-789",
    audioData: new Blob(["audio"], { type: "audio/wav" }),
    durationMs: 1000,
    recordedAt: new Date("2000-01-01T00:00:00Z"),
    sampleRate: 48000,
    notes: "optional",
    ...overrides,
  };
}

function mockClient() {
  return {
    getHeaders: vi.fn(() => ({})),
    getDirectoryContents: vi.fn(async () => []),
    exists: vi.fn(async () => false),
    createDirectory: vi.fn(async () => undefined),
    putFileContents: vi.fn(async () => true),
    getFileContents: vi.fn(async () => "[]"),
    lock: vi.fn(async () => ({ token: "t" })),
    unlock: vi.fn(async () => undefined),
  } as unknown as WebDAVClient;
}

describe("WebDAVStorageAdaptor basics", () => {
  let mock: WebDAVClient;

  const config: WebDAVConfig = {
    type: "webdav",
    endPoint: "https://example.com/webdav",
    rootFolder: "/apps/app",
    username: "u",
    password: "p",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mock = mockClient();
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mock);
  });

  it("healthCheck returns ok=true when root validation succeeds", async () => {
    vi.mocked(mock.getDirectoryContents).mockResolvedValue([
      { name: "x" },
    ] as unknown as FileStat[]);
    const adaptor = new WebDAVStorageAdaptor(config);
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);
  });

  it("saveRecording writes audio and updates speaker metadata", async () => {
    // metadata file exists
    mock.exists = vi.fn(async () => true);
    mock.getFileContents = vi.fn(async () =>
      JSON.stringify([
        {
          promptId: "prompt-old",
          clipId: "clip-old",
          speakerId: "speaker-789",
          durationMs: 10,
          recordedAt: new Date("1999-01-01T00:00:00Z").toISOString(),
          sampleRate: 44100,
          notes: "old",
        },
      ]),
    );

    const adaptor = new WebDAVStorageAdaptor(config);
    await adaptor.saveRecording(makeClip());

    const putCalls = vi.mocked(mock.putFileContents).mock.calls;
    const targets = putCalls.map((c) => c[0] as string);

    // At least one audio write + one metadata write should happen.
    expect(targets.length).toBeGreaterThanOrEqual(2);
    expect(targets.join("\n")).toContain("clip-abc.wav");

    expect(
      targets.some((t) =>
        t.includes(
          `${MAIN_FOLDERS.METADATA_FOLDER}/${speakerMetadataFilename(
            makeClip(),
          )}`,
        ),
      ),
    ).toBe(true);

    expect(mock.lock).toHaveBeenCalled();
    expect(mock.unlock).toHaveBeenCalled();
  });
  it("batchSaveRecording writes audio and updates speaker metadata", async () => {
    // metadata file exists
    mock.exists = vi.fn(async () => true);
    mock.getFileContents = vi.fn(async () =>
      JSON.stringify([
        {
          promptId: "prompt-old",
          clipId: "clip-old",
          speakerId: "speaker-789",
          durationMs: 10,
          recordedAt: new Date("1999-01-01T00:00:00Z").toISOString(),
          sampleRate: 44100,
          notes: "old",
        },
      ]),
    );

    const adaptor = new WebDAVStorageAdaptor(config);
    const clip1 = makeClip({ clipId: "clip-abc" });
    const clip2 = makeClip({ clipId: "clip-def" });
    await adaptor.batchSaveRecordings([clip1, clip2]);

    const putCalls = vi.mocked(mock.putFileContents).mock.calls;
    const targets = putCalls.map((c) => c[0] as string);

    // At least one audio write + one metadata write should happen.
    expect(targets.length).toBeGreaterThanOrEqual(2);
    const joined = targets.join("\n");
    expect(joined).toContain("clip-abc.wav");
    expect(joined).toContain("clip-def.wav");

    expect(
      targets.some((t) =>
        t.includes(
          `${MAIN_FOLDERS.METADATA_FOLDER}/${speakerMetadataFilename(clip1)}`,
        ),
      ),
    ).toBe(true);

    expect(mock.lock).toHaveBeenCalled();
    expect(mock.unlock).toHaveBeenCalled();
  });
});
describe("WebDAVStorageAdaptor error handling", () => {
  const config: WebDAVConfig = {
    type: "webdav",
    endPoint: "https://example.com/webdav",
    rootFolder: "/apps/app",

    username: "u",
    password: "p",
  };

  it("should report authentication_failed and reject saves when createClient throws", async () => {
    (createClient as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      () => {
        throw new Error("bad client options");
      },
    );

    const adaptor = new WebDAVStorageAdaptor(config);

    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(false);
    expect(status.message).toBe("authentication failed");
    await expect(adaptor.saveRecording(makeClip())).rejects.toThrow(
      "authentication failed",
    );

    (createClient as unknown as ReturnType<typeof vi.fn>).mockReset();
  });

  it("should report authentication_failed when server response is 401 during initialization", async () => {
    const failingClient = mockClient();
    failingClient.getDirectoryContents = vi.fn(async () => {
      throw new Error("401 Unauthorized");
    });

    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
      failingClient,
    );

    let adaptor: WebDAVStorageAdaptor | undefined;
    try {
      // constructor may throw; if it doesn't, we can assert via healthCheck.
      adaptor = new WebDAVStorageAdaptor(config);
    } catch {
      // fall through
    }

    if (adaptor) {
      const status = await adaptor.healthCheck().catch(() => null);
      expect(status?.ok ?? false).toBe(false);
      expect(status?.message).toBe("authentication failed");
    }
  });

  it("should report incorrect_configuration when server response is 404 during initialization", async () => {
    const failingClient = mockClient();
    failingClient.getDirectoryContents = vi.fn(async () => {
      throw new Error("404 Not Found");
    });

    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
      failingClient,
    );

    let adaptor: WebDAVStorageAdaptor | undefined;
    try {
      adaptor = new WebDAVStorageAdaptor(config);
    } catch {
      // fall through
    }

    if (adaptor) {
      const status = await adaptor.healthCheck().catch(() => null);
      expect(status?.ok ?? false).toBe(false);
      expect(status?.message).toBe("incorrect configuration");
    }
  });

  it("should report insufficient_permission when server response is 403 during root folder creation", async () => {
    const failingClient = mockClient();
    vi.mocked(failingClient.getDirectoryContents).mockResolvedValue([
      { name: "x" },
    ] as unknown as FileStat[]);
    failingClient.createDirectory = vi.fn(async () => {
      const err = new Error("403 Forbidden");
      throw err;
    });

    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
      failingClient,
    );

    let adaptor: WebDAVStorageAdaptor | undefined;
    try {
      adaptor = new WebDAVStorageAdaptor(config);
    } catch {
      // fall through
    }

    if (adaptor) {
      const status = await adaptor.healthCheck().catch(() => null);
      expect(status?.ok ?? false).toBe(false);
      expect(status?.message).toBe("insufficient permission");
    }
  });
});

describe("WebDAVStorageAdaptor fixes", () => {
  const config: WebDAVConfig = {
    type: "webdav",
    endPoint: "https://example.com/webdav",
    rootFolder: "/apps/app",
    username: "u",
    password: "p",
  };
  let mock: WebDAVClient;

  beforeEach(() => {
    vi.clearAllMocks();
    mock = mockClient();
    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mock);
  });

  function putTargets(): string[] {
    return vi
      .mocked(mock.putFileContents)
      .mock.calls.map((c) => c[0] as string);
  }

  /** The JSON written to the given metadata file in the last write. */
  function writtenMetadata(filename: string): { clipId: string }[] {
    const call = vi
      .mocked(mock.putFileContents)
      .mock.calls.filter((c) => (c[0] as string).endsWith(filename))
      .at(-1);
    return JSON.parse(call![1] as string);
  }

  it("saves audio under recordings/{promptId}/ inside the root folder", async () => {
    const adaptor = new WebDAVStorageAdaptor(config);
    await adaptor.saveRecording(makeClip());
    expect(putTargets()).toContain(
      `/apps/app/${MAIN_FOLDERS.RECORDINGS_FOLDER}/prompt-123/clip-abc.wav`,
    );
  });

  it("files each clip in a batch under its own prompt and speaker", async () => {
    const adaptor = new WebDAVStorageAdaptor(config);
    const a = makeClip({ clipId: "a", promptId: "p1", speakerId: "s1" });
    const b = makeClip({ clipId: "b", promptId: "p2", speakerId: "s2" });
    await adaptor.batchSaveRecordings([a, b]);

    const targets = putTargets();
    expect(targets).toContain("/apps/app/recordings/p1/a.wav");
    expect(targets).toContain("/apps/app/recordings/p2/b.wav");
    expect(writtenMetadata("clips-s1.json").map((m) => m.clipId)).toEqual([
      "a",
    ]);
    expect(writtenMetadata("clips-s2.json").map((m) => m.clipId)).toEqual([
      "b",
    ]);
  });

  it("does nothing for an empty batch", async () => {
    const adaptor = new WebDAVStorageAdaptor(config);
    await expect(adaptor.batchSaveRecordings([])).resolves.toBeUndefined();
    expect(mock.putFileContents).not.toHaveBeenCalled();
  });

  it("throws and skips metadata for clips whose audio failed to upload", async () => {
    mock.putFileContents = vi.fn(
      async (path: string) => !path.endsWith("b.wav"),
    );
    const adaptor = new WebDAVStorageAdaptor(config);
    const a = makeClip({ clipId: "a" });
    const b = makeClip({ clipId: "b" });

    await expect(adaptor.batchSaveRecordings([a, b])).rejects.toThrow(
      "Failed to save 1 of 2 recordings",
    );
    expect(
      writtenMetadata(speakerMetadataFilename(a)).map((m) => m.clipId),
    ).toEqual(["a"]);
  });

  it("doesn't duplicate metadata when a save is retried", async () => {
    mock.exists = vi.fn(async () => true);
    mock.getFileContents = vi.fn(async () =>
      JSON.stringify([toAudioMetadataJson(makeClip())]),
    );
    const adaptor = new WebDAVStorageAdaptor(config);
    await adaptor.saveRecording(makeClip());

    expect(
      writtenMetadata(speakerMetadataFilename(makeClip())).map((m) => m.clipId),
    ).toEqual(["clip-abc"]);
  });

  it("sends the lock token when writing a locked metadata file and then unlocks it", async () => {
    mock.exists = vi.fn(async () => true);
    const adaptor = new WebDAVStorageAdaptor(config);
    await adaptor.saveRecording(makeClip());

    const metadataPut = vi
      .mocked(mock.putFileContents)
      .mock.calls.find((c) => (c[0] as string).endsWith(".json"));
    expect(metadataPut![2]).toEqual({ headers: { If: "(<t>)" } });
    expect(mock.unlock).toHaveBeenCalledWith(metadataPut![0], "<t>");
  });

  it("unlocks the metadata file even when the write fails", async () => {
    mock.exists = vi.fn(async () => true);
    mock.putFileContents = vi.fn(
      async (path: string) => !path.endsWith(".json"),
    );
    const adaptor = new WebDAVStorageAdaptor(config);

    await expect(adaptor.saveRecording(makeClip())).rejects.toThrow(
      "Failed to save metadata file",
    );
    expect(mock.unlock).toHaveBeenCalled();
  });

  it("keeps both clips when two saves for the same speaker overlap", async () => {
    // A tiny in-memory server, so the second save reads what the first one wrote.
    const files = new Map<string, string>();
    mock.exists = vi.fn(async (path: string) => files.has(path));
    mock.getFileContents = vi.fn(async (path: string) => files.get(path) ?? "");
    mock.putFileContents = vi.fn(async (path: string, data: unknown) => {
      // Let the other save run in between, like a slow network would.
      await new Promise((resolve) => setTimeout(resolve, 5));
      files.set(path, typeof data === "string" ? data : "audio");
      return true;
    });
    mock.createDirectory = vi.fn(async (path: string) => {
      files.set(path, "");
    });

    const adaptor = new WebDAVStorageAdaptor(config);
    await Promise.all([
      adaptor.saveRecording(makeClip({ clipId: "a" })),
      adaptor.saveRecording(makeClip({ clipId: "b" })),
    ]);

    const metadataPath = `/apps/app/${MAIN_FOLDERS.METADATA_FOLDER}/${speakerMetadataFilename(makeClip())}`;
    const saved = JSON.parse(files.get(metadataPath)!) as { clipId: string }[];
    expect(saved.map((m) => m.clipId).sort()).toEqual(["a", "b"]);
  });

  it("reports connection_failed instead of hanging when the server is unreachable", async () => {
    mock.getDirectoryContents = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const adaptor = new WebDAVStorageAdaptor(config);

    await expect(adaptor.saveRecording(makeClip())).rejects.toThrow(
      "connection failed",
    );
    const status = await adaptor.healthCheck();
    expect(status).toEqual({ ok: false, message: "connection failed" });
  });

  it("recovers on the next health check once the server is back", async () => {
    vi.mocked(mock.getDirectoryContents).mockRejectedValueOnce(
      new Error("404 Not Found"),
    );
    const adaptor = new WebDAVStorageAdaptor(config);
    await expect(adaptor.saveRecording(makeClip())).rejects.toThrow(
      "incorrect configuration",
    );

    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);
    await expect(adaptor.saveRecording(makeClip())).resolves.toBeUndefined();
  });
});

function toAudioMetadataJson(clip: ClipRecord) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { audioData, ...metadata } = clip;
  return metadata;
}
