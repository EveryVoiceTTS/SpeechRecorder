import { inject, Service, signal } from '@angular/core';
import { HealthStatus } from '@speech-recorder/storage-adaptor';

import { ClipRecord, MAX_SKIP_REASON_LENGTH, RecordedTake } from '../models/clip';
import { STORAGE_ADAPTOR } from '../storage/storage-adaptor.token';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/**
 * Saves what a speaker records or skips: audio goes to the configured
 * StorageAdaptor, and clip and skip records go to Supabase.
 */
@Service()
export class ClipService {
  private readonly storage = inject(STORAGE_ADAPTOR);
  private readonly supabase = injectSupabaseClientIfConfigured();
  private readonly saveError = signal<string | null>(null);

  /**
   * Why the most recent batch failed to save, or null if it saved (or none has
   * been submitted yet). Shown by the toolbar's storage status icon.
   */
  readonly lastSaveError = this.saveError.asReadonly();

  private readonly progress = signal<{ saved: number; total: number } | null>(null);

  /** How far the batch being submitted has uploaded, or null when none is. */
  readonly uploadProgress = this.progress.asReadonly();

  /**
   * Saves a finished batch (PRD 5.1 step 9): the audio first, then one
   * `clip_record` row per take, so a row never points at audio that wasn't
   * written.
   */
  async submitRecordings(speakerId: string, takes: RecordedTake[]): Promise<void> {
    try {
      await this.saveBatch(speakerId, takes);
      this.saveError.set(null);
    } catch (error) {
      this.saveError.set(error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      this.progress.set(null);
    }
  }

  /** Forgets the last save failure, e.g. when the speaker re-checks storage. */
  clearSaveError(): void {
    this.saveError.set(null);
  }

  private async saveBatch(speakerId: string, takes: RecordedTake[]): Promise<void> {
    const clips = takes.map((take) => toClipRecord(speakerId, take));
    await this.storage.batchSaveRecordings(clips, (saved, total) =>
      this.progress.set({ saved, total }),
    );

    if (!this.supabase) {
      return;
    }
    const { error } = await this.supabase.from('clip_record').insert(
      clips.map((clip, i) => ({
        id: clip.clipId,
        prompt_id: takes[i].prompt.id,
        text_recorded: takes[i].prompt.text,
        storage_path: storagePath(clip),
        duration_ms: clip.durationMs,
        sample_rate: clip.sampleRate,
        recorded_at: clip.recordedAt.toISOString(),
      })),
    );
    if (error) {
      throw new Error(`Couldn't save clip records: ${error.message}`);
    }
  }

  /**
   * Records that the signed-in speaker skipped a prompt (PRD 5.1 step 4), so
   * it isn't offered to them again. The reason is optional.
   *
   * TODO: without Supabase, skips aren't saved anywhere.
   */
  async skipPrompt(promptId: number, reason: string): Promise<void> {
    const trimmedReason = reason.trim().slice(0, MAX_SKIP_REASON_LENGTH);
    if (!this.supabase) {
      return;
    }
    const { error } = await this.supabase.from('prompt_skip_record').insert({
      prompt_id: promptId,
      skip_reason: trimmedReason ? [trimmedReason] : null,
    });
    if (error) {
      throw new Error(`Couldn't save the skip: ${error.message}`);
    }
  }

  async healthCheck(): Promise<HealthStatus> {
    return this.storage.healthCheck();
  }
}

function toClipRecord(speakerId: string, take: RecordedTake): ClipRecord {
  return {
    clipId: take.clipId,
    promptId: String(take.prompt.id),
    speakerId,
    audioData: take.audio,
    durationMs: Math.round(take.durationMs),
    sampleRate: take.sampleRate,
    recordedAt: take.recordedAt,
  };
}

/**
 * Where the storage adaptor writes a clip, relative to the community's storage
 * root.
 *
 * QUESTION: this duplicates the path layout inside the S3 and local adaptors
 * (`recordings/{promptId}/{clipId}.wav`). Should `saveRecording` return the
 * path it wrote instead, so the two can't drift apart?
 */
function storagePath(clip: ClipRecord): string {
  return `recordings/${clip.promptId}/${clip.clipId}.wav`;
}
