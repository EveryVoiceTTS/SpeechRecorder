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
/**
 * Returns
 * @param clip
 * @returns speaker filename based on clip record
 */
// TODO: replace the per-speaker metadata file with one write-once JSON file per
// clip (`recordings/{promptId}/{clipId}.json`, written by the storage broker before
// the audio), plus a daily snapshot. Decided 2026-12-02; see status.md §3.
export const speakerMetadataFilename = (clip: ClipRecord) =>
  `clips-${clip.speakerId}.json`;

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
