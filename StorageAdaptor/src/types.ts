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

export interface GoogleDriveConfig {
  folderName: string;
  credentialsFile: string;
}

export interface S3Config {
  endpoint?: string;
  bucket: string;
  prefix: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export interface CommunityConfig {
  backend: "google_drive" | "s3" | "nextcloud" | "local" | "memory";
  localBackup?: boolean;
  community: {
    name: string;
    languageCode: string;
    contactEmail: string;
  };
  recording: {
    targetClipsPerSentence: number;
    minClipDurationMs: number;
    maxClipDurationMs: number;
    samplingRate: 16000 | 22050 | 24000 | 44100 | 48000 | 96000;
  };
  backendConfig: GoogleDriveConfig | S3Config | object;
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
