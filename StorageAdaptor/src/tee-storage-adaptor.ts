import { LocalStorageAdaptor } from "./local-storage-adaptor";
import type { ClipRecord, HealthStatus, StorageAdaptor } from "./types";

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
   * Throws an error if either or both operations fail.
   */
  async saveRecording(clip: ClipRecord): Promise<void> {
    const results = await Promise.allSettled([
      this.primary.saveRecording(clip),
      this.secondary.saveRecording(clip),
    ]);

    this.handleSettledResults(results, "saveRecording");
  }

  /**
   * Saves a batch of recordings to both adapters simultaneously.
   * Throws an error if either or both operations fail.
   */
  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    const results = await Promise.allSettled([
      this.primary.batchSaveRecordings(clips),
      this.secondary.batchSaveRecordings(clips),
    ]);

    this.handleSettledResults(results, "batchSaveRecordings");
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
      return { ok: false, message: h.reason };
    });

    switch (true) {
      case primaryHealth.ok && secondaryHealth.ok:
        return { ok: true };
      case !primaryHealth.ok && !secondaryHealth.ok:
        return {
          ok: false,
          message: `Both storage are not available: ${primaryHealth.message} and ${secondaryHealth.message}`,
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

  /**
   * Helper to evaluate Promise.allSettled outcomes and raise appropriate errors.
   */
  private handleSettledResults(
    results: PromiseSettledResult<void>[],
    operationName: string,
  ): void {
    const failures = results
      .filter((r): r is PromiseRejectedResult => r.status === "rejected")
      .map((r) => r.reason);

    if (failures.length === 0) return;

    if (failures.length === 2) {
      throw new Error(
        `TeeStorageAdaptor: Both backends failed during ${operationName}. Primary error: ${failures[0]}. Secondary error: ${failures[1]}`,
      );
    }

    // Determine which one failed based on index
    const location = results[0].status === "rejected" ? "Local" : "Cloud";
    throw new Error(
      `TeeStorageAdaptor: ${location} backend failed during ${operationName}. Error: ${failures[0]}`,
    );
  }
}
