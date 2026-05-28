import { vi } from "vitest";
import type { StorageAdaptor, ClipRecord, HealthStatus } from "../../types";

export class MockStorageAdaptor implements StorageAdaptor {
  public recordings = new Map<string, ClipRecord>();
  private isHealthy = true;

  public saveRecording = vi.fn(async (clip: ClipRecord): Promise<void> => {
    this.ensureHealthy();
    this.recordings.set(clip.clipId, { ...clip });
  });

  public batchSaveRecordings = vi.fn(
    async (clips: ClipRecord[]): Promise<void> => {
      this.ensureHealthy();
      for (const clip of clips) {
        this.recordings.set(clip.clipId, { ...clip });
      }
    },
  );

  public healthCheck = vi.fn(async (): Promise<HealthStatus> => {
    return {
      ok: this.isHealthy,
      message: this.isHealthy
        ? undefined
        : "MockStorageAdaptor: Storage backend network failure.",
    };
  });

  /**
   * Forces the healthCheck to return false or mimic a database crash.
   */
  public setHealthy(state: boolean): void {
    this.isHealthy = state;
  }

  /**
   * Reset all spying tracking calls and clear the in-memory storage arrays.
   */
  public clearMock(): void {
    this.recordings.clear();
    this.isHealthy = true;
    this.saveRecording.mockClear();
    this.batchSaveRecordings.mockClear();
    this.healthCheck.mockClear();
  }

  private ensureHealthy(): void {
    if (!this.isHealthy) {
      throw new Error("MockStorageAdaptor: Storage backend network failure.");
    }
  }
}
