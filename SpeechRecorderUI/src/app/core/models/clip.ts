/** A recorded clip, submitted or awaiting submission to storage. */
export interface ClipRecord {
  clipId: string;
  sentenceId: string;
  speakerId: string;
  audioData: Blob;
  durationMs: number;
  sampleRate: number;
  recordedAt: Date;
  notes?: string;
}

/**
 * A sentence a speaker chose not to record.
 *
 * PRD 5.1 step 4: a skip may include a plain-text reason under 150 chars.
 * TODO: enforce the 150-char limit once the skip UI is built.
 */
export interface SkippedSentence {
  sentenceId: string;
  speakerId: string;
  reason: string;
  skippedAt: Date;
}
