import { Sentence } from './sentence';

/**
 * How many sentences a speaker records before progressing to the next batch
 * (PRD 6.1).
 *
 */
export const DEFAULT_BATCH_SIZE = 5;

/** Tracks a speaker's progress through their current batch of sentences. */
export interface RecordingSession {
  speakerId: string;
  batch: Sentence[];
  completedInBatch: number;
  startedAt: Date;
}
