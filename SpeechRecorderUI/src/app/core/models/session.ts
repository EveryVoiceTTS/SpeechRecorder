import { Prompt } from './prompt';

/**
 * How many prompts a speaker records before progressing to the next batch
 * (PRD 6.1).
 *
 */
export const DEFAULT_BATCH_SIZE = 5;

/** Tracks a speaker's progress through their current batch of prompts. */
export interface RecordingSession {
  speakerId: string;
  batch: Prompt[];
  completedInBatch: number;
  startedAt: Date;
}
