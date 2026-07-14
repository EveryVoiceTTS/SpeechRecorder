import {
  LocalStorageAdaptor,
  type UploadFailure,
} from "./local-storage-adaptor";
import {
  toAudioMetadata,
  type ClipRecord,
  type HealthStatus,
  type StorageAdaptor,
} from "./types";

/**
 * A composite storage adapter that mirrors operations across two underlying
 * storage implementations, functioning similarly to the Linux `tee` command.
 *
 * Writes duplicated across all registered adaptors to ensure data redundancy.
 *
 * This implementation requires the primary adaptor to be an instance of
 * LocalStorageAdaptor.
 */
export class TeeStorageAdaptor implements StorageAdaptor {
  private primary: LocalStorageAdaptor;
  private secondary: StorageAdaptor;

  constructor(primary: LocalStorageAdaptor, secondary: StorageAdaptor) {
    // run-time validation that the primary adaptor is in fact
    // an instance of LocalStorageAdaptor
    if (!(primary instanceof LocalStorageAdaptor)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const actualType = (primary as any)?.constructor?.name ?? typeof primary;
      throw new TypeError(
        `Invalid argument: Expected an instance of LocalStorageAdaptor, but received ${actualType}.`,
      );
    }

    // The secondary adaptor should not be local storage, it has no useful
    // purpose and would be confusing to users.
    if (secondary instanceof LocalStorageAdaptor) {
      throw new TypeError(
        "Invalid argument: The secondary adapter must be a cloud-based implementation, but received an instance of LocalStorageAdaptor.",
      );
    }

    this.primary = primary;
    this.secondary = secondary;
  }

  /**
   * Saves a recording to both adapters simultaneously.
   * Throws an error if the local storage fails.
   */
  async saveRecording(clip: ClipRecord): Promise<void> {
    await this.primary.saveRecording(clip).catch((err: unknown) => {
      throw wrapError("TeeStorageAdaptor: local backend failed", err);
    });

    const secondarySaved = await this.secondary
      .saveRecording(clip)
      .then(() => true)
      .catch(async (err: unknown) => {
        await this.registerFailedUploads([clip], "saveRecording", err).catch(
          (registerErr: unknown) => {
            throw wrapError(
              "TeeStorageAdaptor: could not register failed uploads",
              registerErr,
            );
          },
        );
        return false;
      });

    if (!secondarySaved) return;

    await this.primary.retryUploads(this.secondary);
  }

  /**
   * Saves a batch of recordings to both adapters simultaneously.
   * Throws an error if the local storage fails.
   */
  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    await this.primary.batchSaveRecordings(clips).catch((err: unknown) => {
      throw wrapError("TeeStorageAdaptor: local backend failed", err);
    });

    const secondarySaved = await this.secondary
      .batchSaveRecordings(clips)
      .then(() => true)
      .catch(async (err: unknown) => {
        await this.registerFailedUploads(
          clips,
          "batchSaveRecordings",
          err,
        ).catch((registerErr: unknown) => {
          throw wrapError(
            "TeeStorageAdaptor: could not register failed uploads",
            registerErr,
          );
        });
      });

    if (!secondarySaved) return;

    await this.primary.retryUploads(this.secondary);
  }

  /**
   * Checks the health of both adapters.
   */
  async healthCheck(): Promise<HealthStatus> {
    const results = await Promise.allSettled([
      this.primary.healthCheck(),
      this.secondary.healthCheck(),
    ]);

    // capture rejected promises and convert them to a failed HealthStatus type
    const [primaryHealth, secondaryHealth] = results.map((h) => {
      if (h.status === "fulfilled") return h.value;
      return {
        ok: false,
        message:
          h.reason instanceof Error ? h.reason.message : String(h.reason),
      };
    });

    switch (true) {
      case primaryHealth.ok && secondaryHealth.ok:
        return { ok: true };
      case !primaryHealth.ok && !secondaryHealth.ok:
        return {
          ok: false,
          message: `Both storage backends are not available: ${primaryHealth.message} and ${secondaryHealth.message}`,
        };
      case primaryHealth.ok && !secondaryHealth.ok:
        return {
          ok: false,
          message: `Cloud storage is not available: ${secondaryHealth.message}`,
        };
      default:
        return {
          ok: false,
          message: `Local storage is not available: ${primaryHealth.message}`,
        };
    }
  }

  // register uploads that have failed
  private async registerFailedUploads(
    clips: ClipRecord[],
    operation: UploadFailure["operation"],
    reason: unknown,
  ) {
    const now = new Date();

    await this.primary.appendUploadFailures(
      clips.map((clip) => ({
        metadata: toAudioMetadata(clip),
        failureCount: 1,
        retryCount: 0,
        firstFailedAt: now,
        lastFailedAt: now,
        lastErrorMessage:
          reason instanceof Error ? reason.message : String(reason),
        operation: operation,
      })),
    );
  }
}

function wrapError(msg: string, err: unknown): Error {
  return new Error(
    msg + `, cause: ${err instanceof Error ? err.message : String(err)}`,
  );
}
