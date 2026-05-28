import { describe, it, expect, beforeEach } from "vitest";
import { MockStorageAdaptor } from "./mock-storage-adaptor";
import type { ClipRecord } from "../../types";

// A dummy service that uses the StorageAdaptor
class ExampleService {
  constructor(private storage: MockStorageAdaptor) {}

  async uploadClip(clip: ClipRecord) {
    const health = await this.storage.healthCheck();
    if (!health.ok) {
      throw new Error(`Upload failed: ${health.message}`);
    }
    await this.storage.saveRecording(clip);
  }
}

describe("VideoService with MockStorageAdaptor", () => {
  let mockStorage: MockStorageAdaptor;
  let service: ExampleService;

  const dummyClip: ClipRecord = {
    clipId: "clip-123",
    durationMs: 1000,
    recordedAt: new Date(),
    sampleRate: 48000,
    sentenceId: "sentence-1",
    speakerId: "speaker-1",
    audioData: new Blob(["audio-binary-payload"], { type: "audio/wav" }),
  };

  beforeEach(() => {
    mockStorage = new MockStorageAdaptor();
    service = new ExampleService(mockStorage);
  });

  it("should successfully save a recording when storage is healthy", async () => {
    await service.uploadClip(dummyClip);

    // Check the in-memory Map updated
    expect(mockStorage.recordings.has("clip-123")).toBe(true);
    expect(mockStorage.recordings.get("clip-123")).toEqual(dummyClip);

    // Verify the Vitest spy tracking worked
    expect(mockStorage.healthCheck).toHaveBeenCalledTimes(1);
    expect(mockStorage.saveRecording).toHaveBeenCalledWith(dummyClip);
  });

  it("should throw an error and fail to save when storage is unhealthy", async () => {
    // Force the mock into a failed state
    mockStorage.setHealthy(false);

    // Expect the service to throw based on health check failure
    await expect(service.uploadClip(dummyClip)).rejects.toThrow();

    // Verify that saveRecording was never triggered
    expect(mockStorage.saveRecording).not.toHaveBeenCalled();
    expect(mockStorage.recordings.has("clip-123")).toBe(false);
  });

  it("should clear its state when clearMock is called", async () => {
    // Add data to the mock
    await service.uploadClip(dummyClip);

    mockStorage.clearMock();

    // Verify tracking data and map are wiped clean
    expect(mockStorage.recordings.size).toBe(0);
    expect(mockStorage.saveRecording).toHaveBeenCalledTimes(0);
  });
});
