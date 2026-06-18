/**
 * @vitest-environment jsdom
 */

import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { TeeStorageAdaptor } from "./tee-storage-adaptor";
import { LocalStorageAdaptor } from "./local-storage-adaptor";
import { MockStorageAdaptor } from "./test/mocks/mock-storage-adaptor";
import { type ClipRecord } from "./types";
import { mock } from "fsa-mock";

const sampleClip: Readonly<ClipRecord> = {
  clipId: "clip-123",
  speakerId: "speaker-456",
  audioData: new Blob(["dummy-wav-data"], { type: "audio/wav" }),
  durationMs: 5500,
  recordedAt: new Date(),
  sampleRate: 48000,
  sentenceId: "sentence1",
};

describe("TeeStorageAdaptor Unit Tests", () => {
  let primary: LocalStorageAdaptor;
  let secondary: MockStorageAdaptor;
  let teeAdaptor: TeeStorageAdaptor;
  const VIRTUAL_ROOT = "root";

  beforeEach(() => {
    mock.install();
    mock.makeDir(VIRTUAL_ROOT);
    mock.onDirectoryPicker(() => VIRTUAL_ROOT);

    primary = new LocalStorageAdaptor();
    secondary = new MockStorageAdaptor();
  });

  afterEach(() => {
    mock.uninstall();
    vi.restoreAllMocks();
  });

  describe("Constructor Guard Rails", () => {
    it("should throw a TypeError if the primary adaptor is not a LocalStorageAdaptor", () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const invalidPrimary = new MockStorageAdaptor() as any;
      expect(() => new TeeStorageAdaptor(invalidPrimary, secondary)).toThrow(
        TypeError,
      );
    });

    it("should throw a TypeError if the secondary adaptor is a LocalStorageAdaptor", () => {
      expect(() => new TeeStorageAdaptor(primary, primary)).toThrow(TypeError);
    });

    it("should instantiate successfully when given valid parameters", () => {
      expect(() => new TeeStorageAdaptor(primary, secondary)).not.toThrow();
    });
  });

  describe("Write Operations (saveRecording & batchSaveRecordings)", () => {
    beforeEach(() => {
      teeAdaptor = new TeeStorageAdaptor(primary, secondary);
    });

    it("should complete successfully if both backends succeed", async () => {
      vi.spyOn(primary, "saveRecording").mockResolvedValue(undefined);
      vi.spyOn(secondary, "saveRecording").mockResolvedValue(undefined);

      await expect(teeAdaptor.saveRecording(sampleClip)).resolves.not.toThrow();
      expect(primary.saveRecording).toHaveBeenCalledWith(sampleClip);
      expect(secondary.saveRecording).toHaveBeenCalledWith(sampleClip);
    });

    it("should throw a localized error if only the primary (local) backend fails", async () => {
      vi.spyOn(primary, "saveRecording").mockRejectedValue(
        new Error("Disk Full"),
      );
      vi.spyOn(secondary, "saveRecording").mockResolvedValue(undefined);

      await expect(teeAdaptor.saveRecording(sampleClip)).rejects.toThrow(Error);
    });

    it("should throw a localized error if only the secondary (cloud) backend fails", async () => {
      vi.spyOn(primary, "saveRecording").mockResolvedValue(undefined);
      vi.spyOn(secondary, "saveRecording").mockRejectedValue(
        new Error("Network Timeout"),
      );

      await expect(teeAdaptor.saveRecording(sampleClip)).rejects.toThrow(Error);
    });

    it("should throw a comprehensive composite error if both backends fail simultaneously", async () => {
      vi.spyOn(primary, "batchSaveRecordings").mockRejectedValue(
        new Error("Local Crash"),
      );
      vi.spyOn(secondary, "batchSaveRecordings").mockRejectedValue(
        new Error("Cloud Crash"),
      );

      await expect(
        teeAdaptor.batchSaveRecordings([sampleClip]),
      ).rejects.toThrow(Error);
    });
  });

  describe("Health Checks", () => {
    beforeEach(() => {
      teeAdaptor = new TeeStorageAdaptor(primary, secondary);
    });

    it("should return ok: true if both services are healthy", async () => {
      vi.spyOn(primary, "healthCheck").mockResolvedValue({ ok: true });
      vi.spyOn(secondary, "healthCheck").mockResolvedValue({ ok: true });

      const status = await teeAdaptor.healthCheck();
      expect(status).toEqual({ ok: true });
    });

    it("should report cloud unavailability if secondary is unhealthy", async () => {
      vi.spyOn(primary, "healthCheck").mockResolvedValue({ ok: true });
      vi.spyOn(secondary, "healthCheck").mockResolvedValue({
        ok: false,
        message: "Out of Sync",
      });

      const status = await teeAdaptor.healthCheck();
      expect(status.ok).toBe(false);
    });

    it("should report local unavailability if primary is unhealthy", async () => {
      vi.spyOn(primary, "healthCheck").mockResolvedValue({
        ok: false,
        message: "No write lock",
      });
      vi.spyOn(secondary, "healthCheck").mockResolvedValue({ ok: true });

      const status = await teeAdaptor.healthCheck();
      expect(status.ok).toBe(false);
    });

    it("should handle unexpected critical error rejections inside health check safely", async () => {
      vi.spyOn(primary, "healthCheck").mockRejectedValue(
        new Error("Fatal Local"),
      );
      vi.spyOn(secondary, "healthCheck").mockRejectedValue(
        new Error("Fatal Cloud"),
      );

      const status = await teeAdaptor.healthCheck();
      expect(status.ok).toBe(false);
    });
  });
});
