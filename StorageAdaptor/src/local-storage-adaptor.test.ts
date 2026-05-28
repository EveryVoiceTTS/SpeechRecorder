/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { LocalStorageAdaptor } from "./local-storage-adaptor";
import { mock } from "fsa-mock";
import { ClipRecord } from "./types";

describe("LocalStorageAdaptor", () => {
  let adaptor: LocalStorageAdaptor;

  beforeEach(() => {
    mock.install();
    vi.stubGlobal("showDirectoryPicker", window.showDirectoryPicker);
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
    vi.stubGlobal(
      "showDirectoryPicker",
      vi.fn().mockRejectedValue(new DOMException("AbortError")),
    );

    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(false);
  });

  it("should save a recording and create files within the folder structure", async () => {
    const spy = vi.spyOn(window, "showDirectoryPicker");

    const sampleClip: ClipRecord = {
      clipId: "clip-123",
      speakerId: "speaker-456",
      audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
      durationMs: 5500,
      recordedAt: new Date(),
      sampleRate: 48000,
      sentenceId: "sentence1",
    };

    await adaptor.saveRecording(sampleClip);

    expect(spy).toHaveBeenCalledTimes(1);
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);

    // Check path generation using fsa-mock's assertion tools
    expect(mock.isDir("recordings")).toBe(true);
    expect(mock.isDir("metadata")).toBe(true);

    expect(
      mock.isFile(`recordings/${sampleClip.sentenceId}/clip-123.wav`),
    ).toBe(true);
    expect(mock.isFile("metadata/clips-speaker-456.json")).toBe(true);

    // Validate WAV data content
    const wavBuffer = mock.contents(
      `recordings/${sampleClip.sentenceId}/clip-123.wav`,
    );
    const wavText = new TextDecoder().decode(wavBuffer);
    expect(wavText).toBe("dummy-wav-data");

    // Validate Metadata JSON content and strip evaluation
    const jsonBuffer = mock.contents("metadata/clips-speaker-456.json");
    const jsonText = new TextDecoder().decode(jsonBuffer);
    const parsed = JSON.parse(jsonText);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].clipId).toBe("clip-123");
    expect(parsed[0].speakerId).toBe("speaker-456");
    expect(parsed[0]).not.toHaveProperty("audioData");
  });

  it("should save a batch of recordings and create files within the folder structure", async () => {
    const spy = vi.spyOn(window, "showDirectoryPicker");

    const sampleClip: ClipRecord = {
      clipId: "clip-123",
      speakerId: "speaker-456",
      audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
      durationMs: 5500,
      recordedAt: new Date(),
      sampleRate: 48000,
      sentenceId: "sentence1",
    };

    await adaptor.batchSaveRecordings([sampleClip]);

    expect(spy).toHaveBeenCalledTimes(1);
    const status = await adaptor.healthCheck();
    expect(status.ok).toBe(true);

    // Check path generation using fsa-mock's assertion tools
    expect(mock.isDir("recordings")).toBe(true);
    expect(mock.isDir("metadata")).toBe(true);

    expect(
      mock.isFile(`recordings/${sampleClip.sentenceId}/clip-123.wav`),
    ).toBe(true);
    expect(mock.isFile("metadata/clips-speaker-456.json")).toBe(true);

    // Validate WAV data content
    const wavBuffer = mock.contents(
      `recordings/${sampleClip.sentenceId}/clip-123.wav`,
    );
    const wavText = new TextDecoder().decode(wavBuffer);
    expect(wavText).toBe("dummy-wav-data");

    // Validate Metadata JSON content and strip evaluation
    const jsonBuffer = mock.contents("metadata/clips-speaker-456.json");
    const jsonText = new TextDecoder().decode(jsonBuffer);
    const parsed = JSON.parse(jsonText);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].clipId).toBe("clip-123");
    expect(parsed[0].speakerId).toBe("speaker-456");
    expect(parsed[0]).not.toHaveProperty("audioData");
  });
});
