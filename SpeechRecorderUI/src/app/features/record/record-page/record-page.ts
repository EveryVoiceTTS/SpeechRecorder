import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { Sentence } from '../../../core/models/sentence';
import { DEFAULT_BATCH_SIZE } from '../../../core/models/session';
import { AudioRecorderService } from '../../../core/services/audio-recorder';
import { ClipService } from '../../../core/services/clip';
import { ConfigService } from '../../../core/services/config';
import { SentenceService } from '../../../core/services/sentence';
import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';

import { BatchProgress } from '../batch-progress/batch-progress';
import { RecordingControls } from '../recording-controls/recording-controls';
import { SentencePrompt } from '../sentence-prompt/sentence-prompt';

interface PendingClip {
  blob: Blob;
  durationMs: number;
  url: string;
}

/**
 * The core recording flow (PRD 5.1): pick a batch of sentences, record ->
 * play back -> submit or re-record, repeat, then celebrate at the end of
 * the batch.
 */
@Component({
  selector: 'app-record-page',
  imports: [BatchProgress, SentencePrompt, RecordingControls, MatButtonModule],
  templateUrl: './record-page.html',
  styleUrl: './record-page.scss',
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class RecordPage {
  private readonly sentenceService = inject(SentenceService);
  private readonly clipService = inject(ClipService);
  private readonly configService = inject(ConfigService);
  private readonly authentication = inject(AuthenticationStateService);
  protected readonly recorder = inject(AudioRecorderService);

  protected readonly loading = signal(true);
  protected readonly batch = signal<Sentence[]>([]);
  protected readonly currentIndex = signal(0);
  protected readonly completedInBatch = signal(0);
  protected readonly batchComplete = signal(false);
  protected readonly pendingClip = signal<PendingClip | null>(null);
  protected readonly tooShort = signal(false);

  protected readonly currentSentence = computed<Sentence | null>(
    () => this.batch()[this.currentIndex()] ?? null,
  );

  constructor() {
    void this.loadBatch();
  }

  protected async startNextBatch(): Promise<void> {
    await this.loadBatch();
  }

  protected async onRecordStart(): Promise<void> {
    await this.recorder.start();
  }

  protected async onRecordStop(): Promise<void> {
    const result = await this.recorder.stop();
    const minDurationMs = this.configService.getConfig().recording.minClipDurationMs;

    if (result.durationMs < minDurationMs) {
      this.tooShort.set(true);
      this.pendingClip.set(null);
      return;
    }

    this.tooShort.set(false);
    this.pendingClip.set({
      blob: result.blob,
      durationMs: result.durationMs,
      url: URL.createObjectURL(result.blob),
    });
  }

  protected onReRecord(): void {
    this.discardPendingClip();
    this.tooShort.set(false);
    this.recorder.reset();
  }

  protected async onSubmit(): Promise<void> {
    const clip = this.pendingClip();
    const sentence = this.currentSentence();
    if (!clip || !sentence) {
      return;
    }
    const speakerId = this.currentSpeakerId();
    if (!speakerId) {
      return;
    }

    await this.clipService.saveRecording({
      clipId: crypto.randomUUID(),
      sentenceId: sentence.id,
      speakerId,
      audioData: clip.blob,
      durationMs: clip.durationMs,
      sampleRate: this.configService.getConfig().recording.samplingRate,
      recordedAt: new Date(),
    });

    this.discardPendingClip();
    this.recorder.reset();
    this.advance();
  }

  protected async onSkip(reason: string): Promise<void> {
    const sentence = this.currentSentence();
    if (!sentence) {
      return;
    }
    const speakerId = this.currentSpeakerId();
    if (!speakerId) {
      return;
    }

    await this.clipService.skipSentence({
      sentenceId: sentence.id,
      speakerId,
      reason,
      skippedAt: new Date(),
    });

    this.recorder.reset();
    this.advance();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    if (this.batchComplete() || this.loading()) {
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault();
      if (this.recorder.state() === 'idle') {
        void this.onRecordStart();
      } else if (this.recorder.state() === 'recording') {
        void this.onRecordStop();
      }
    } else if (event.code === 'Enter' && this.pendingClip() && !this.tooShort()) {
      event.preventDefault();
      void this.onSubmit();
    }
  }

  private async loadBatch(): Promise<void> {
    this.loading.set(true);
    const speakerId = this.currentSpeakerId();
    if (!speakerId) {
      this.batch.set([]);
      this.loading.set(false);
      return;
    }

    // TODO: filtering out already-seen sentences client-side only works
    // because storage is in-memory for now. A real backend should accept an
    // excludeSentenceIds-style filter instead. See
    // internal_documentation/implementation-plan.md open questions 1 and 8.
    const seen = this.clipService.seenSentenceIds(speakerId);
    const sentences = await this.sentenceService.listSentences({ randomized: true });
    const nextBatch = sentences
      .filter((sentence) => !seen.has(sentence.id))
      .slice(0, DEFAULT_BATCH_SIZE);

    this.batch.set(nextBatch);
    this.currentIndex.set(0);
    this.completedInBatch.set(0);
    this.batchComplete.set(false);
    this.loading.set(false);
  }

  private advance(): void {
    this.completedInBatch.update((n) => n + 1);
    if (this.currentIndex() + 1 < this.batch().length) {
      this.currentIndex.update((i) => i + 1);
    } else {
      this.batchComplete.set(true);
    }
  }

  private discardPendingClip(): void {
    const clip = this.pendingClip();
    if (clip) {
      URL.revokeObjectURL(clip.url);
    }
    this.pendingClip.set(null);
  }

  private currentSpeakerId(): string | null {
    const state = this.authentication.authenticationState();
    return state.status === 'authenticated' ? state.session.user.id : null;
  }
}
