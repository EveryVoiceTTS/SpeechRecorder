import { type CommunityConfig } from "./config";

export interface Sentence {
  id: string;
  text: string;
  language: string;
  dataset: string;
  domain: string;
  source: string;
}

export interface SentenceFilter {
  languageId?: string;
  datasetId?: string;
  randomized?: boolean;
  domain?: string;
  limit?: number;
}

export interface ClipRecord {
  clipId: string;
  sentenceId: string; // from Sentence
  speakerId: string;
  audioData: Blob;
  durationMs: number;
  sampleRate: number;
  recordedAt: Date;
  notes?: string;
}

export type AudioMetadata = Omit<ClipRecord, "audioData">;

export type ExportFormat = "everyvoice" | "json";

export interface ExportOptions {
  includeUnvalidated?: boolean;
  includeUnrecorded?: boolean;
}

export interface ExportResult {
  format: ExportFormat;
  clipCount: number;
  exportedAt: Date;
}

export interface HealthStatus {
  ok: boolean;
  message?: string;
}

export interface StorageAdaptor {
  // Save a recorded audio clip and its metadata
  saveRecording(clip: ClipRecord): Promise<void>;

  // Save a batch of recorded audio clips and their metadata
  // AP: Not sure if we should limit this to a batch of 5 like in CommonVoice?
  batchSaveRecordings(clips: ClipRecord[]): Promise<void>;

  // Retrieve the next batch of sentences for the speaker queue
  // Actually, this shouldn't be in the StorageAdaptor, since the sentences are stored elsewhere
  // Not sure where to put it, so will leave as TODO for now.
  listSentences?(filters?: SentenceFilter): Promise<Sentence[]>;

  // Export clips in the specified format from storage backend
  // AP: I'm not sure if we want to be able to export the dataset from within the application...
  //     We might need to discuss this.
  exportDataset?(
    format: ExportFormat,
    options?: ExportOptions,
  ): Promise<ExportResult>;

  // Return backend health/connectivity status
  healthCheck(): Promise<HealthStatus>;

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
  SENTENCE_FOLDER: "sentences",
  RECORDINGS_FOLDER: "recordings",
  METADATA_FOLDER: "metadata",
  EXPORTS_FOLDER: "exports",
};
