import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AudioView } from '../../../shared/audio-view/audio-view';

/** How often the elapsed time updates while recording, in milliseconds. */
const CLOCK_INTERVAL_MS = 250;

/**
 * Record / stop / listen back / accept / re-record / skip controls for the
 * current prompt (PRD 5.1 steps 4-7, 6.1). Purely presentational -- all
 * recording and saving happens in the parent RecordPage.
 *
 * The controls keep one height in every state (decided 2026-12-08): the big
 * button, or the player once there's a take, sits in the same place, with
 * one line for a message under it and the buttons below that. So nothing on
 * the page moves when recording starts or stops.
 *
 * QUESTION: PRD 5.1 step 7 calls the per-prompt button "Submit", but step 9
 * also has the speaker submit the whole batch. To keep the two apart, the
 * per-prompt button is "Accept" and the batch button is "Submit recordings".
 */
@Component({
  selector: 'app-recording-controls',
  imports: [AudioView, MatButtonModule, MatIconModule],
  templateUrl: './recording-controls.html',
  styleUrl: './recording-controls.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordingControls {
  readonly recording = input(false);
  /** Microphone input level, roughly 0-1, while recording. */
  readonly level = input(0);
  /** The longest a recording may be (`max_clip_duration_ms`). */
  readonly maxDurationMs = input(15000);
  /** Object URL of this prompt's recorded take, if there is one. */
  readonly takeUrl = input<string | null>(null);
  /** The take's audio, drawn as the player's position bar so problems are easy to spot. */
  readonly takeAudio = input<Blob | null>(null);
  readonly takeAccepted = input(false);
  readonly tooShort = input(false);

  readonly toggleRecording = output<void>();
  readonly accept = output<void>();
  readonly reRecord = output<void>();
  /** Asks to skip this prompt; the parent asks for a reason. */
  readonly skip = output<void>();

  /** How long the current recording has been going, in milliseconds. */
  protected readonly elapsedMs = signal(0);
  /** e.g. "0:03 of 0:15". */
  protected readonly elapsedText = computed(
    () => `${formatTime(this.elapsedMs())} of ${formatTime(this.maxDurationMs())}`,
  );

  private readonly player = viewChild(AudioView);

  constructor() {
    // A clock for the elapsed time, running only while recording.
    effect((onCleanup) => {
      if (!this.recording()) return;
      const startedAt = Date.now();
      this.elapsedMs.set(0);
      const clock = setInterval(
        () => this.elapsedMs.set(Date.now() - startedAt),
        CLOCK_INTERVAL_MS,
      );
      onCleanup(() => clearInterval(clock));
    });
  }

  /** Plays or pauses the take, if there is one (the Record page's P shortcut). */
  togglePlayback(): void {
    this.player()?.togglePlayback();
  }
}

/** "0:03", "0:15". */
function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
