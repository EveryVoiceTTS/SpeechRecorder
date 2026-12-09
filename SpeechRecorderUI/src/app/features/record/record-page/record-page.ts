import { Component, computed, DestroyRef, effect, inject, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';
import { RecordedTake } from '../../../core/models/clip';
import { Prompt, PromptFilter, PromptFilterOptions } from '../../../core/models/prompt';
import { DEFAULT_BATCH_SIZE } from '../../../core/models/session';
import {
  AudioRecorderService,
  savedBelowConfiguredRate,
} from '../../../core/services/audio-recorder';
import { ClipService } from '../../../core/services/clip';
import { ConfigService } from '../../../core/services/config';
import { PromptService } from '../../../core/services/prompt';
import { DeviceCopyService } from '../../../core/storage/device-copy';
import { SavedOnDeviceOnlyError } from '../../../core/storage/device-copy-storage-adaptor';

import { BatchProgress, SlotStatus } from '../batch-progress/batch-progress';
import { BoothBroadcaster } from '../booth/booth-broadcaster';
import { BoothState } from '../booth/booth-channel';
import { DeviceCopyToggle } from '../device-copy-toggle/device-copy-toggle';
import { PromptDisplay } from '../prompt-display/prompt-display';
import { PromptFilters } from '../prompt-filters/prompt-filters';
import {
  MicrophoneDetailsDialog,
  MicrophoneDetailsDialogData,
} from '../microphone-details-dialog/microphone-details-dialog';
import {
  LeaveRecordingsDialog,
  LeaveRecordingsDialogData,
} from '../leave-recordings-dialog/leave-recordings-dialog';
import { isActivatable, isTextEntry } from '../../../shared/keyboard';
import { RecordingControls } from '../recording-controls/recording-controls';
import { SkipPromptDialog, SkipPromptDialogData } from '../skip-prompt-dialog/skip-prompt-dialog';
import { ConfirmsLeaving } from './leave-guard';

/** A recording of one prompt, kept in the browser until the batch is submitted. */
interface Take extends Omit<RecordedTake, 'prompt'> {
  /** Object URL for listening back. */
  url: string;
  accepted: boolean;
}

/** One prompt in the current batch, and the speaker's recording of it (if any). */
interface BatchSlot {
  prompt: Prompt;
  take: Take | null;
}

/**
 * - loading: fetching filter options or a batch of prompts
 * - active: the speaker is working through the batch
 * - submitting: saving the batch
 * - complete: the batch was saved; show the congratulations screen
 * - ended: the speaker chose to stop for now
 * - error: prompts couldn't be loaded
 */
type PageStatus = 'loading' | 'active' | 'submitting' | 'complete' | 'ended' | 'error';

/**
 * The core recording flow (PRD 5.1), modelled on CommonVoice (PRD 7): the
 * speaker gets a batch of up to 5 prompts, records and accepts each one
 * (listening back first), then submits the whole batch.
 *
 * Keyboard shortcuts: Space starts/stops recording, P plays or pauses the
 * recording, Enter accepts it (or submits once all are accepted), S asks to
 * skip the current prompt, and 1-5 go to that prompt in the batch. They're
 * ignored while a pop-up is open.
 *
 * Layout (2026-12-08): the prompt card and the controls under it keep a fixed
 * height, so nothing moves between prompts or when recording starts and
 * stops. The batch's progress and Submit stay in a bar at the bottom of the
 * window.
 *
 * "Booth display" opens a second window with just the prompt, for a speaker
 * in a recording booth while someone else runs this page (see booth/).
 */
@Component({
  selector: 'app-record-page',
  imports: [
    BatchProgress,
    DeviceCopyToggle,
    PromptDisplay,
    PromptFilters,
    RecordingControls,
    MatButtonModule,
    MatIconModule,
  ],
  templateUrl: './record-page.html',
  styleUrl: './record-page.scss',
  providers: [BoothBroadcaster],
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
})
export class RecordPage implements ConfirmsLeaving {
  private readonly promptService = inject(PromptService);
  private readonly clipService = inject(ClipService);
  protected readonly uploadProgress = this.clipService.uploadProgress;
  private readonly configService = inject(ConfigService);
  private readonly authentication = inject(AuthenticationStateService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  protected readonly recorder = inject(AudioRecorderService);
  private readonly booth = inject(BoothBroadcaster);
  private readonly deviceCopy = inject(DeviceCopyService);

  /** The microphone, when its rate is below the community's (known after the first take). */
  protected readonly lowRateMicrophone = computed(() => {
    const info = this.recorder.microphone();
    return savedBelowConfiguredRate(info) ? info : null;
  });

  protected readonly status = signal<PageStatus>('loading');
  protected readonly errorMessage = signal('');
  protected readonly filterOptions = signal<PromptFilterOptions | null>(null);
  protected readonly filter = signal<PromptFilter>({
    languageId: null,
    datasetId: null,
    categoryId: null,
    randomized: true,
  });
  protected readonly slots = signal<BatchSlot[]>([]);
  protected readonly currentIndex = signal(0);
  protected readonly tooShort = signal(false);
  protected readonly submittedCount = signal(0);
  /** Whether the full filter form is open (see PromptFilters). */
  protected readonly filtersOpen = signal(false);
  private skipInProgress = false;
  /** Stops a recording automatically at `max_clip_duration_ms`. */
  private maxLengthTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly maxDurationMs = this.configService.getConfig().recording.maxClipDurationMs;
  private readonly controls = viewChild(RecordingControls);

  protected readonly currentSlot = computed(() => this.slots()[this.currentIndex()] ?? null);
  protected readonly isRecording = computed(() => this.recorder.state() === 'recording');
  protected readonly slotStatuses = computed(() => this.slots().map(slotStatus));
  protected readonly hasTakes = computed(() => this.slots().some((slot) => slot.take !== null));
  protected readonly submittedLabel = computed(() => recordingCount(this.submittedCount()));
  /** Recordings that would be lost by leaving now: recorded, but not yet saved. */
  protected readonly unsubmittedCount = computed(() =>
    this.status() === 'active' || this.status() === 'submitting'
      ? this.slots().filter((slot) => slot.take !== null).length
      : 0,
  );
  protected readonly allAccepted = computed(
    () => this.slots().length > 0 && this.slots().every((slot) => slot.take?.accepted),
  );
  /** What the booth display shows: the prompt while working through a batch. */
  private readonly boothState = computed<BoothState>(() => {
    const slot = this.currentSlot();
    const working = this.status() === 'active' || this.status() === 'submitting';
    return {
      prompt:
        working && slot
          ? {
              text: slot.prompt.text,
              secondaryText: slot.prompt.secondaryText,
              number: this.currentIndex() + 1,
              total: this.slots().length,
            }
          : null,
      recording: this.isRecording(),
    };
  });
  protected readonly showBatchBar = computed(
    () =>
      (this.status() === 'active' || this.status() === 'submitting') && this.currentSlot() !== null,
  );

  constructor() {
    // Stop the microphone and free audio memory if the speaker navigates away.
    // Leaving with unsubmitted recordings asks first (`confirmLeave`).
    inject(DestroyRef).onDestroy(() => this.clearSlots());
    effect(() => this.booth.publish(this.boothState()));
    void this.initialize();
  }

  /**
   * Asks before leaving the page with unsubmitted recordings (the route's
   * `confirmLeaving` guard). Someone who has just signed out may always leave:
   * they can't submit anyway, and staying would strand them on this page.
   */
  async confirmLeave(): Promise<boolean> {
    const count = this.unsubmittedCount();
    if (count === 0 || this.authentication.authenticationState().status !== 'authenticated') {
      return true;
    }
    const dialog = this.dialog.open<LeaveRecordingsDialog, LeaveRecordingsDialogData, boolean>(
      LeaveRecordingsDialog,
      { data: { count } },
    );
    return (await firstValueFrom(dialog.afterClosed())) === true;
  }

  /**
   * Closing the tab or reloading with unsubmitted recordings shows the
   * browser's own "Leave site?" prompt. Browsers don't allow custom text there.
   */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.unsubmittedCount() > 0) {
      event.preventDefault();
    }
  }

  protected async onFilterChange(filter: PromptFilter): Promise<void> {
    this.filter.set(filter);
    await this.loadBatch();
  }

  protected async startNextBatch(): Promise<void> {
    await this.loadBatch();
  }

  protected stopForNow(): void {
    this.status.set('ended');
  }

  /** Shows which microphone and sample rates the browser is recording with. */
  protected showMicrophoneDetails(): void {
    this.dialog.open<MicrophoneDetailsDialog, MicrophoneDetailsDialogData>(
      MicrophoneDetailsDialog,
      { data: { configuredSampleRate: this.configService.getConfig().recording.samplingRate } },
    );
  }

  /** Opens the prompt in a second window, for a monitor in the recording booth. */
  protected openBoothDisplay(): void {
    void this.booth.open();
  }

  protected retry(): void {
    void (this.filterOptions() ? this.loadBatch() : this.initialize());
  }

  protected async toggleRecording(): Promise<void> {
    if (this.isRecording()) {
      await this.stopRecording();
    } else {
      await this.startRecording();
    }
  }

  /** Accepts the current recording and moves on to the next prompt (PRD 5.1 steps 7-8). */
  protected acceptTake(): void {
    const take = this.currentSlot()?.take;
    if (!take || take.accepted) {
      return;
    }
    this.replaceTake(this.currentIndex(), { ...take, accepted: true });

    const slots = this.slots();
    const nextAfterCurrent = slots.findIndex(
      (slot, i) => i > this.currentIndex() && !slot.take?.accepted,
    );
    const next =
      nextAfterCurrent >= 0 ? nextAfterCurrent : slots.findIndex((slot) => !slot.take?.accepted);
    if (next >= 0) {
      this.selectSlot(next);
    }
  }

  protected async reRecord(): Promise<void> {
    this.replaceTake(this.currentIndex(), null);
    await this.startRecording();
  }

  protected selectSlot(index: number): void {
    if (this.isRecording() || index < 0 || index >= this.slots().length) {
      return;
    }
    this.clearMaxLengthTimer();
    this.recorder.reset();
    this.tooShort.set(false);
    this.currentIndex.set(index);
  }

  /** Asks for an optional reason, then skips the current prompt. */
  protected askToSkip(): void {
    if (!this.currentSlot() || this.isRecording() || this.skipInProgress) {
      return;
    }
    const { skipReasons, allowOtherSkipReason } = this.configService.getConfig().recording;
    this.dialog
      .open<SkipPromptDialog, SkipPromptDialogData, string>(SkipPromptDialog, {
        data: { reasons: skipReasons, allowOther: allowOtherSkipReason },
      })
      .afterClosed()
      .subscribe((reason) => {
        if (reason !== undefined) {
          void this.skip(reason);
        }
      });
  }

  /**
   * Skips the current prompt (PRD 5.1 step 4) and puts a new prompt in its
   * place, so the batch stays full while prompts remain.
   */
  protected async skip(reason: string): Promise<void> {
    const slot = this.currentSlot();
    if (!slot || this.isRecording() || this.skipInProgress) {
      return;
    }
    this.skipInProgress = true;
    const index = this.currentIndex();

    try {
      await this.clipService.skipPrompt(slot.prompt.id, reason);
      const batchIds = this.slots().map((s) => s.prompt.id);
      const [replacement] = await this.promptService.nextPrompts(this.filter(), 1, batchIds);

      this.replaceTake(index, null);
      this.slots.update((slots) =>
        replacement
          ? slots.map((s, i) => (i === index ? { prompt: replacement, take: null } : s))
          : slots.filter((_, i) => i !== index),
      );
      this.currentIndex.set(Math.min(index, Math.max(this.slots().length - 1, 0)));
      this.tooShort.set(false);
      this.snackBar.open('Prompt skipped', undefined, { duration: 2500 });
    } catch (error) {
      this.snackBar.open(messageOf(error), 'Dismiss');
    } finally {
      this.skipInProgress = false;
    }
  }

  /** Saves every recording in the batch (PRD 5.1 step 9). */
  protected async submitBatch(): Promise<void> {
    const speakerId = this.currentSpeakerId();
    if (!this.allAccepted() || this.status() !== 'active' || !speakerId) {
      return;
    }
    const takes: RecordedTake[] = this.slots().flatMap(({ prompt, take }) =>
      take
        ? [
            {
              prompt,
              clipId: take.clipId,
              audio: take.audio,
              durationMs: take.durationMs,
              sampleRate: take.sampleRate,
              recordedAt: take.recordedAt,
            },
          ]
        : [],
    );

    this.status.set('submitting');
    try {
      await this.clipService.submitRecordings(speakerId, takes);
    } catch (error) {
      this.status.set('active');
      this.snackBar.open(
        error instanceof SavedOnDeviceOnlyError
          ? error.message
          : `Couldn't save your recordings: ${messageOf(error)}`,
        'Dismiss',
      );
      return;
    }

    this.submittedCount.set(takes.length);
    this.clearSlots();
    this.status.set('complete');
    const copyFailure = this.deviceCopy.lastFailure();
    if (copyFailure) {
      // The upload worked, so nothing is lost; the speaker should still know.
      this.snackBar.open(
        `${recordingCount(takes.length)} submitted, but the copy on this computer ` +
          `wasn't saved (${copyFailure}).`,
        'Dismiss',
      );
    } else {
      this.snackBar.open(`${recordingCount(takes.length)} submitted`, undefined, {
        duration: 4000,
      });
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (this.status() !== 'active' || !this.currentSlot()) {
      return;
    }
    // A pop-up (skip, microphone details) has the keyboard to itself.
    if (this.dialog.openDialogs.length > 0) {
      return;
    }
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target && isTextEntry(target)) {
      return;
    }

    if (/^[1-9]$/.test(event.key)) {
      this.selectSlot(Number(event.key) - 1);
    } else if (event.key === 's' || event.key === 'S') {
      this.askToSkip();
    } else if (event.key === 'p' || event.key === 'P') {
      this.controls()?.togglePlayback();
    } else if (event.key === ' ' || event.key === 'Enter') {
      // A focused button already responds to Space and Enter; let it.
      if (target && isActivatable(target)) {
        return;
      }
      event.preventDefault();
      if (event.key === ' ') {
        void this.toggleRecording();
      } else if (this.allAccepted()) {
        void this.submitBatch();
      } else {
        this.acceptTake();
      }
    }
  }

  private async initialize(): Promise<void> {
    this.status.set('loading');
    try {
      const options = await this.promptService.recordableFilterOptions();
      const communityLanguage = this.configService.getConfig().community.languageCode;
      this.filterOptions.set(options);
      this.filter.update((filter) => ({
        ...filter,
        languageId: options.languages.some((l) => l.id === communityLanguage)
          ? communityLanguage
          : null,
      }));
    } catch (error) {
      this.showError(error);
      return;
    }
    await this.loadBatch();
  }

  private async loadBatch(): Promise<void> {
    this.status.set('loading');
    this.clearSlots();
    try {
      const prompts = await this.promptService.nextPrompts(this.filter(), DEFAULT_BATCH_SIZE);
      this.slots.set(prompts.map((prompt) => ({ prompt, take: null })));
      this.currentIndex.set(0);
      this.status.set('active');
    } catch (error) {
      this.showError(error);
    }
  }

  private async startRecording(): Promise<void> {
    this.tooShort.set(false);
    const { samplingRate, maxClipDurationMs } = this.configService.getConfig().recording;
    try {
      await this.recorder.start(samplingRate);
      this.maxLengthTimer = setTimeout(() => {
        if (this.isRecording()) {
          void this.stopRecording();
          this.snackBar.open(
            `Recording stopped at the maximum length (${maxClipDurationMs / 1000} seconds).`,
            undefined,
            { duration: 4000 },
          );
        }
      }, maxClipDurationMs);
    } catch {
      this.snackBar.open(
        "Couldn't use your microphone. Check that this site is allowed to use it.",
        'Dismiss',
      );
    }
  }

  private async stopRecording(): Promise<void> {
    this.clearMaxLengthTimer();
    const result = await this.recorder.stop();
    if (result.durationMs < this.configService.getConfig().recording.minClipDurationMs) {
      this.tooShort.set(true);
      return;
    }
    this.replaceTake(this.currentIndex(), {
      clipId: crypto.randomUUID(),
      audio: result.blob,
      durationMs: result.durationMs,
      sampleRate: result.sampleRate,
      recordedAt: new Date(),
      url: URL.createObjectURL(result.blob),
      accepted: false,
    });
  }

  /** Sets a slot's take, freeing the previous recording's audio if it's being replaced. */
  private replaceTake(index: number, take: Take | null): void {
    const previous = this.slots()[index]?.take;
    if (previous && previous.url !== take?.url) {
      URL.revokeObjectURL(previous.url);
    }
    this.slots.update((slots) => slots.map((slot, i) => (i === index ? { ...slot, take } : slot)));
  }

  private clearSlots(): void {
    for (const slot of this.slots()) {
      if (slot.take) {
        URL.revokeObjectURL(slot.take.url);
      }
    }
    this.slots.set([]);
    this.clearMaxLengthTimer();
    this.recorder.reset();
    this.tooShort.set(false);
  }

  private clearMaxLengthTimer(): void {
    clearTimeout(this.maxLengthTimer);
    this.maxLengthTimer = undefined;
  }

  private showError(error: unknown): void {
    this.errorMessage.set(messageOf(error));
    this.status.set('error');
  }

  private currentSpeakerId(): string | null {
    const state = this.authentication.authenticationState();
    return state.status === 'authenticated' ? state.session.user.id : null;
  }
}

function slotStatus(slot: BatchSlot): SlotStatus {
  if (!slot.take) {
    return 'empty';
  }
  return slot.take.accepted ? 'accepted' : 'pending';
}

/** "1 recording", "5 recordings". */
function recordingCount(count: number): string {
  return `${count} recording${count === 1 ? '' : 's'}`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
