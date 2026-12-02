import {
  ClipRecord,
  HealthStatus,
  LocalStorageAdaptor,
  StorageAdaptor,
  TeeStorageAdaptor,
} from '@speech-recorder/storage-adaptor';

/**
 * Saves to the remote adaptor, and also to a folder on this device whenever
 * `copyToDevice()` says so. The check happens on every save, so a speaker can
 * switch the copy on or off without reloading.
 *
 * TODO: the device copy still writes the old per-speaker metadata file. It
 * should write the same per-clip JSON the storage broker writes (status.md §3).
 */
export class DeviceCopyStorageAdaptor implements StorageAdaptor {
  private readonly withDeviceCopy: StorageAdaptor;

  constructor(
    private readonly remote: StorageAdaptor,
    private readonly copyToDevice: () => boolean,
  ) {
    this.withDeviceCopy = new TeeStorageAdaptor(new LocalStorageAdaptor(), remote);
  }

  saveRecording(clip: ClipRecord): Promise<void> {
    return this.current().saveRecording(clip);
  }

  batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    return this.current().batchSaveRecordings(clips);
  }

  /** The status icon reports the remote storage, which every save depends on. */
  healthCheck(): Promise<HealthStatus> {
    return this.remote.healthCheck();
  }

  getRecordingUrl(clipId: string): Promise<string> {
    if (!this.remote.getRecordingUrl) {
      return Promise.reject(new Error('This storage cannot play recordings back.'));
    }
    return this.remote.getRecordingUrl(clipId);
  }

  private current(): StorageAdaptor {
    return this.copyToDevice() ? this.withDeviceCopy : this.remote;
  }
}
