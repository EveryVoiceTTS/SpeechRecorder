import type { ClipRecord, HealthStatus, StorageAdaptor } from "./types";

declare global {
  var _mock_storage: unknown | undefined;
}

/**
 * MemoryStorageAdaptor an implementation of the StorageAdaptor
 * that stores data in memory.
 */
export class MemoryStorageAdaptor implements StorageAdaptor {
  public recordings = new Map<string, ClipRecord>();

  constructor(devMode = false) {
    if (devMode) {
      globalThis._mock_storage = this;
      console.log(
        "🛠️ Inspection ready: Type `_mock_storage` in the browser console.",
      );
    }
  }

  async saveRecording(clip: ClipRecord) {
    this.recordings.set(clip.clipId, clip);
  }

  async batchSaveRecordings(clips: ClipRecord[]) {
    await Promise.all(clips.map((clip) => this.saveRecording(clip)));
  }

  async healthCheck(): Promise<HealthStatus> {
    return { ok: true };
  }
}
