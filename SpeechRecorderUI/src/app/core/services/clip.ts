import { inject, Service } from '@angular/core';

import { ClipRecord, SkippedSentence } from '../models/clip';
import { STORAGE_ADAPTOR } from '../storage/storage-adaptor.token';
import { HealthStatus } from '@speech-recorder/storage-adaptor';

/**
 * Records what a speaker has submitted or skipped.
 *
 * TODO: this stores skipped sentences in memory (lost on page reload) and never
 * talks to a real backend. A real implementation would call through to a
 * StorageAdaptor instance `saveSkipped`/`loadSkipped`, or a separate database service
 * to track a speaker's recording progress.
 * See internal_documentation/implementation-plan.md open questions 1 and 8.
 */
@Service()
export class ClipService {
  private readonly storage = inject(STORAGE_ADAPTOR);
  private readonly skips: SkippedSentence[] = [];

  async saveRecording(clip: ClipRecord): Promise<void> {
    return this.storage.saveRecording(clip);
  }

  async batchSaveRecordings(clips: ClipRecord[]): Promise<void> {
    return this.storage.batchSaveRecordings(clips);
  }

  async skipSentence(skip: SkippedSentence): Promise<void> {
    console.warn('skipSentence is not implemented in StorageAdaptor');
    this.skips.push(skip);
  }

  async healthCheck(): Promise<HealthStatus> {
    return this.storage.healthCheck();
  }

  /**
   * Sentence IDs this speaker has already recorded or skipped in this
   * browser session, so they aren't served again (PRD 6.2).
   *
   * QUESTION: this only covers the current in-memory session, not a
   * speaker's full history across visits -- real dedupe needs persistence
   * that doesn't exist yet. See internal_documentation/implementation-plan.md open questions
   * 1 and 8.
   */
  seenSentenceIds(speakerId: string): Set<string> {
    console.warn('StorageAdaptor does not have a getRecordedSentences() or equivalent');

    // const recorded = this.clips
    //   .filter((clip) => clip.speakerId === speakerId)
    //   .map((clip) => clip.sentenceId);
    const skipped = this.skips
      .filter((skip) => skip.speakerId === speakerId)
      .map((skip) => skip.sentenceId);
    return new Set([...skipped]);
  }
}
