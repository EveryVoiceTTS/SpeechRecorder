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
          sentenceId: "sentence-123",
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
          sentenceId: "sentence-123",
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
describe("WebDAVStorageAdaptor  error handling", () => {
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
