import type { PromptShown } from "./clip-metadata";
import { type CommunityConfig } from "./config";

export interface Prompt {
  id: string;
  text: string;
  language: string;
  dataset: string;
  domain: string;
  source: string;
}

export interface PromptFilter {
  languageId?: string;
  datasetId?: string;
  randomized?: boolean;
  domain?: string;
  limit?: number;
}

export interface ClipRecord {
  clipId: string;
  promptId: string; // from Prompt
  speakerId: string;
  audioData: Blob;
  durationMs: number;
  sampleRate: number;
  recordedAt: Date;
  notes?: string;
  /**
   * The prompt as the speaker saw it, for the per-clip JSON the device copy
   * writes (2026-12-08). The broker looks the prompt up itself.
   */
  prompt: PromptShown;
}

export type AudioMetadata = Omit<ClipRecord, "audioData">;

/** Which clips an export includes, by review status. */
export type ReviewStatusFilter = "valid" | "invalid" | "unreviewed";

/**
 * Where an export zip puts the audio:
 * - nested: as in storage, `recordings/<prompt id>/<clip id>.wav`;
 * - flat: all in `wavs/<clip id>.wav`.
 */
export type ZipLayout = "nested" | "flat";

/**
 * What to export. Empty or missing id lists mean "all". Every export writes
 * EveryVoice `metadata.psv` and `clips.json` (decided 2026-12-02).
 */
export interface ExportOptions {
  statuses: ReviewStatusFilter[];
  languageIds?: string[];
  datasetIds?: string[];
  speakerIds?: string[];
  /** Clips recorded at or after this instant (ISO 8601). */
  recordedFrom?: string;
  /** Clips recorded before this instant (ISO 8601). */
  recordedBefore?: string;
  /** Also plan a zip download with the audio, laid out this way. */
  zipLayout?: ZipLayout;
}

/** What the browser needs to build an export zip. */
export interface ExportZipPlan {
  layout: ZipLayout;
  /** Metadata files, laid out to match the audio. */
  files: { name: string; content: string }[];
  /** Each clip's place in the zip, and a short-lived link to its audio (null if it's missing). */
  audio: { clipId: string; path: string; url: string | null }[];
  /** The audio's total size, estimated from durations and sample rates. */
  estimatedBytes: number;
}

export interface ExportResult {
  /** The export's folder, relative to the storage root. */
  folder: string;
  clipCount: number;
  /** The metadata files written to storage, with short-lived download links. */
  files: { name: string; url: string }[];
  /** Present when `zipLayout` was given and some clips matched. */
  zip?: ExportZipPlan;
}

/** An earlier export, as listed from `exports/` in storage (added 2026-12-08). */
export interface PastExport {
  /** The export's folder, relative to the storage root. */
  folder: string;
  /** Its metadata files, with short-lived download links. */
  files: { name: string; url: string }[];
}

/**
 * `export.json`, written with each export: who made it, when, and with which
 * choices. Field names are snake_case, as in the file.
 */
export interface ExportManifest {
  created_at: string;
  initiated_by: { id: string; display_name: string };
  clip_count: number;
  storage_folder: string;
  zip_layout: ZipLayout | null;
  filters: {
    review_statuses: ReviewStatusFilter[];
    language_ids: string[] | null;
    dataset_ids: string[] | null;
    speaker_ids: string[] | null;
    recorded_from: string | null;
    recorded_before: string | null;
  };
}

/** A clip has a record but no audio in storage (e.g. recorded before the broker). */
export class RecordingNotFoundError extends Error {
  constructor(message = "This clip's audio isn't in storage.") {
    super(message);
    this.name = "RecordingNotFoundError";
  }
}

/** Called as clips finish uploading: how many are saved, out of how many. */
export type UploadProgressCallback = (saved: number, total: number) => void;

export interface HealthStatus {
  ok: boolean;
  message?: string;
}

export interface StorageAdaptor {
  // Save a recorded audio clip and its metadata
  saveRecording(clip: ClipRecord): Promise<void>;

  // Save a batch of recorded audio clips and their metadata. Adaptors that
  // upload clip by clip may report progress (clips saved so far, out of total).
  // AP: Not sure if we should limit this to a batch of 5 like in CommonVoice?
  batchSaveRecordings(
    clips: ClipRecord[],
    onProgress?: UploadProgressCallback,
  ): Promise<void>;

  // Retrieve the next batch of prompts for the speaker queue
  // Actually, this shouldn't be in the StorageAdaptor, since the prompts are stored elsewhere
  // Not sure where to put it, so will leave as TODO for now.
  listPrompts?(filters?: PromptFilter): Promise<Prompt[]>;

  // Write an export (metadata only, pointing at the stored audio) to storage.
  // Decided 2026-12-02: exports happen in the app (PRD 5.4 Option A).
  exportDataset?(options: ExportOptions): Promise<ExportResult>;

  // List the most recent exports, newest first.
  listExports?(): Promise<PastExport[]>;

  // Return backend health/connectivity status
  healthCheck(): Promise<HealthStatus>;

  // Return a short-lived link to play a saved clip, e.g. for review. Rejects
  // with RecordingNotFoundError when the clip has no audio in storage.
  getRecordingUrl?(clipId: string): Promise<string>;

  // Return the active configuration (read-only, for display purposes)
  getConfig?(): CommunityConfig;
}

/**
 * Creates an {@link AudioMetadata} object from a full {@link ClipRecord}
 * by omitting the binary `audioData` payload.
 *
 * @param clip - The complete clip record including audio data.
 * @returns The clip metadata without the `audioData` field.
 */
export function toAudioMetadata(clip: ClipRecord): AudioMetadata {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { audioData, ...metadata } = clip;
  return metadata;
}

export const MAIN_FOLDERS = {
  PROMPT_FOLDER: "prompts",
  RECORDINGS_FOLDER: "recordings",
  METADATA_FOLDER: "metadata",
  EXPORTS_FOLDER: "exports",
};
export type StorageAdaptorStatus =
  | "initializing"
  | "authenticating"
  | "authentication_failed"
  | "authenticated"
  | "incorrect_configuration"
  | "insufficient_permission"
  | "connection_failed"
  | "ready";
