import { ClipRecord, HealthStatus, StorageAdaptor } from '@speech-recorder/storage-adaptor';

/**
 * Stands in for a storage backend the app can't use yet (e.g. Google Drive,
 * which waits on the storage broker). Every save fails with `reason`, and the
 * health check reports it, so the storage status icon shows the problem instead
 * of recordings being silently discarded.
 */
export class UnavailableStorageAdaptor implements StorageAdaptor {
  constructor(private readonly reason: string) {}

  async saveRecording(_clip: ClipRecord): Promise<void> {
    throw new Error(this.reason);
  }

  async batchSaveRecordings(_clips: ClipRecord[]): Promise<void> {
    throw new Error(this.reason);
  }

  async healthCheck(): Promise<HealthStatus> {
    return { ok: false, message: this.reason };
  }
}
