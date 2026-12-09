import {
  ClipRecord,
  ExportOptions,
  ExportResult,
  PastExport,
  HealthStatus,
  LocalStorageAdaptor,
  StorageAdaptor,
  UploadProgressCallback,
} from '@speech-recorder/storage-adaptor';

/**
 * The upload failed, but the recordings were saved on this computer. The batch
 * still counts as not saved (no clip records are written), so the speaker can
 * submit it again.
 */
export class SavedOnDeviceOnlyError extends Error {
  constructor(uploadError: unknown) {
    const reason = uploadError instanceof Error ? uploadError.message : String(uploadError);
    super(
      `Couldn't upload your recordings (${reason}), but a copy was saved on this computer. ` +
        'Try submitting again.',
      { cause: uploadError },
    );
    this.name = 'SavedOnDeviceOnlyError';
  }
}

/**
 * Saves to the remote adaptor, and at the same time to a folder on this device whenever
 * `copyToDevice()` says so. The check happens on every save, so a speaker can
 * switch the copy on or off without reloading.
 *
 * A save only succeeds once the upload does: the device copy is extra, never a
 * replacement. (It doesn't use TeeStorageAdaptor, which reports success when
 * only the local copy was written and retries the upload later.)
 *
 * The device copy holds the same files as storage: each clip's audio and its
 * per-clip JSON (2026-12-08), so a resubmitted batch overwrites them.
 *
 * After each save, `reportDeviceCopy` gets the device copy's error, or null when
 * the copy worked or wasn't made, so the page can tell the speaker (2026-12-09).
 */
export class DeviceCopyStorageAdaptor implements StorageAdaptor {
  private readonly device = new LocalStorageAdaptor();

  constructor(
    private readonly remote: StorageAdaptor,
    private readonly copyToDevice: () => boolean,
    private readonly reportDeviceCopy: (error: unknown) => void = () => undefined,
  ) {}

  saveRecording(clip: ClipRecord): Promise<void> {
    return this.batchSaveRecordings([clip]);
  }

  async batchSaveRecordings(
    clips: ClipRecord[],
    onProgress?: UploadProgressCallback,
  ): Promise<void> {
    if (!this.copyToDevice()) {
      this.reportDeviceCopy(null);
      return this.remote.batchSaveRecordings(clips, onProgress);
    }

    // Both run at once, so the upload never waits for the device copy. The
    // device copy is started first: choosing a folder must follow the click.
    const [device, upload] = await Promise.allSettled([
      this.device.batchSaveRecordings(clips),
      this.remote.batchSaveRecordings(clips, onProgress),
    ]);

    if (device.status === 'rejected') {
      console.warn("Couldn't save a copy on this device:", device.reason);
    }
    this.reportDeviceCopy(device.status === 'rejected' ? device.reason : null);
    if (upload.status === 'rejected') {
      throw device.status === 'fulfilled'
        ? new SavedOnDeviceOnlyError(upload.reason)
        : upload.reason;
    }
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

  exportDataset(options: ExportOptions): Promise<ExportResult> {
    if (!this.remote.exportDataset) {
      return Promise.reject(new Error('This storage cannot write exports.'));
    }
    return this.remote.exportDataset(options);
  }

  listExports(): Promise<PastExport[]> {
    if (!this.remote.listExports) {
      return Promise.reject(new Error('This storage cannot list exports.'));
    }
    return this.remote.listExports();
  }
}
