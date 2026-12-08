import { Prompt } from './prompt';

/**
 * A recorded clip in the shape the StorageAdaptor saves. `promptId` is a
 * string because storage paths and the adaptor's types use string keys.
 */
export interface ClipRecord {
  clipId: string;
  promptId: string;
  speakerId: string;
  audioData: Blob;
  durationMs: number;
  sampleRate: number;
  recordedAt: Date;
  notes?: string;
  /** The prompt as shown, for the device copy's per-clip JSON. */
  prompt: Prompt;
}

/** One accepted recording of a prompt, ready to submit with its batch. */
export interface RecordedTake {
  prompt: Prompt;
  /**
   * Chosen when the take is recorded, so retrying a failed submission
   * overwrites the same audio files instead of leaving copies behind.
   */
  clipId: string;
  audio: Blob;
  durationMs: number;
  sampleRate: number;
  recordedAt: Date;
}

/** The longest skip reason a speaker can give (PRD 5.1 step 4). */
export const MAX_SKIP_REASON_LENGTH = 150;
