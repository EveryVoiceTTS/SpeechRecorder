// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  RecordingNotFoundError,
  type ClipRecord,
  type ExportOptions,
  type ExportResult,
  type PastExport,
  type HealthStatus,
  type StorageAdaptor,
  type UploadProgressCallback,
} from "./types";

/** A signed link from the broker for uploading one clip's audio. */
interface UploadLink {
  clipId: string;
  method: string;
  url: string;
  headers: Record<string, string>;
}

/**
 * Saves recordings through the storage broker, a Supabase Edge Function
 * (`supabase/functions/storage`) that holds the real storage credentials.
 *
 * For each batch the broker writes every clip's metadata file, then hands back
 * signed links; this adaptor only uploads the audio bytes to those links. It
 * never sees a storage key, and doesn't know which backend is behind the broker.
 */
export class BrokerStorageAdaptor implements StorageAdaptor {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly functionName = "storage",
  ) {}

  async saveRecording(clip: ClipRecord): Promise<void> {
    await this.batchSaveRecordings([clip]);
  }

  async batchSaveRecordings(
    clips: ClipRecord[],
    onProgress?: UploadProgressCallback,
  ): Promise<void> {
    if (clips.length === 0) return;
    let uploaded = 0;
    onProgress?.(uploaded, clips.length);

    const { uploads } = await this.call<{ uploads: UploadLink[] }>({
      action: "upload",
      clips: clips.map((clip) => ({
        clipId: clip.clipId,
        promptId: Number(clip.promptId),
        durationMs: Math.round(clip.durationMs),
        sampleRate: clip.sampleRate,
        recordedAt: clip.recordedAt.toISOString(),
      })),
    });

    const audioById = new Map(
      clips.map((clip) => [clip.clipId, clip.audioData]),
    );
    const results = await Promise.allSettled(
      uploads.map(async (link) => {
        const response = await fetch(link.url, {
          method: link.method,
          headers: link.headers,
          body: audioById.get(link.clipId),
        });
        if (!response.ok) {
          throw new Error(`upload failed (${response.status})`);
        }
        onProgress?.(++uploaded, clips.length);
      }),
    );
    const failed = results.filter((result) => result.status === "rejected");
    if (failed.length > 0) {
      throw new Error(
        `${failed.length} of ${clips.length} recordings couldn't be uploaded`,
      );
    }
  }

  async healthCheck(): Promise<HealthStatus> {
    try {
      return await this.call<HealthStatus>({ action: "health" });
    } catch (error) {
      return { ok: false, message: (error as Error).message };
    }
  }

  async getRecordingUrl(clipId: string): Promise<string> {
    try {
      const { url } = await this.call<{ url: string }>({
        action: "download",
        clipId,
      });
      return url;
    } catch (error) {
      if (error instanceof BrokerCallError && error.status === 404) {
        throw new RecordingNotFoundError(error.message);
      }
      throw error;
    }
  }

  async exportDataset(options: ExportOptions): Promise<ExportResult> {
    return this.call<ExportResult>({ action: "export", filters: options });
  }

  async listExports(): Promise<PastExport[]> {
    const { exports } = await this.call<{ exports: PastExport[] }>({
      action: "export_history",
    });
    return exports;
  }

  /** Calls the broker, turning its `{ error }` replies into thrown errors. */
  private async call<T>(body: object): Promise<T> {
    const { data, error } = await this.supabase.functions.invoke(
      this.functionName,
      { body },
    );
    if (!error) return data as T;

    const response = (error as { context?: Response }).context;
    if (!(response instanceof Response)) {
      throw new Error("couldn't reach the storage broker");
    }
    const details = await response.json().catch(() => null);
    throw new BrokerCallError(
      details?.error ?? "the storage broker failed",
      response.status,
    );
  }
}

/** An error reply from the broker, with its HTTP status. */
class BrokerCallError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
