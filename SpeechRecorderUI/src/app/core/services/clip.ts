import { Service } from '@angular/core';

import { ClipRecord, SkippedSentence } from '../models/clip';

/**
 * Records what a speaker has submitted or skipped.
 *
 * TODO: this only stores data in memory (lost on page reload) and never
 * talks to a real backend. A real implementation would call through to a
 * StorageAdaptor instance (see StorageAdaptor/src/types.ts's
 * `saveRecording`/`batchSaveRecordings`) -- this is where that would plug
 * in. See Docs/implementation-plan.md open question 16 for why that
 * dependency isn't wired up yet.
 */
@Service()
export class ClipService {
  private readonly clips: ClipRecord[] = [];
  private readonly skips: SkippedSentence[] = [];

  async saveRecording(clip: ClipRecord): Promise<void> {
    this.clips.push(clip);
  }

  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    this.clips.push(...clips);
  }

  async skipSentence(skip: SkippedSentence): Promise<void> {
    this.skips.push(skip);
  }

  /**
   * Sentence IDs this speaker has already recorded or skipped in this
   * browser session, so they aren't served again (PRD 6.2).
   *
   * QUESTION: this only covers the current in-memory session, not a
   * speaker's full history across visits -- real dedupe needs persistence
   * that doesn't exist yet. See Docs/implementation-plan.md open questions
   * 1 and 8.
   */
  seenSentenceIds(speakerId: string): Set<string> {
    const recorded = this.clips
      .filter((clip) => clip.speakerId === speakerId)
      .map((clip) => clip.sentenceId);
    const skipped = this.skips
      .filter((skip) => skip.speakerId === speakerId)
      .map((skip) => skip.sentenceId);
    return new Set([...recorded, ...skipped]);
  }
}
