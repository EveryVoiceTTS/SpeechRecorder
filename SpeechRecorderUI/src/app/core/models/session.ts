import { Sentence } from './sentence';

/**
 * How many sentences a speaker records before progressing to the next batch
 * (PRD 6.1).
 *
 * QUESTION: this is a UI session-pacing number, distinct from
 * community-config.yaml's `recording.targetClipsPerSentence` (how many total
 * recordings a *sentence* needs across all speakers). They share the value 5
 * in the ADR's example config, which may be coincidence -- see
 * Docs/implementation-plan.md open question 10.
 */
export const DEFAULT_BATCH_SIZE = 5;

/** Tracks a speaker's progress through their current batch of sentences. */
export interface RecordingSession {
  speakerId: string;
  batch: Sentence[];
  completedInBatch: number;
  startedAt: Date;
}
