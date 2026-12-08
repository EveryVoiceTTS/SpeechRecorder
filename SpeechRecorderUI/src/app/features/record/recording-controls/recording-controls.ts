import { Component, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { MAX_SKIP_REASON_LENGTH } from '../../../core/models/clip';
import { AudioView } from '../../../shared/audio-view/audio-view';

/**
 * Record / stop / listen back / accept / re-record / skip controls for the
 * current prompt (PRD 5.1 steps 4-7, 6.1). Purely presentational -- all
 * recording and saving happens in the parent RecordPage.
 *
 * QUESTION: PRD 5.1 step 7 calls the per-prompt button "Submit", but step 9
 * also has the speaker submit the whole batch. To keep the two apart, the
 * per-prompt button is "Accept" and the batch button is "Submit recordings".
 */
@Component({
  selector: 'app-recording-controls',
  imports: [
    AudioView,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  templateUrl: './recording-controls.html',
  styleUrl: './recording-controls.scss',
})
export class RecordingControls {
  readonly recording = input(false);
  /** Microphone input level, roughly 0-1, while recording. */
  readonly level = input(0);
  /** Object URL of this prompt's recorded take, if there is one. */
  readonly takeUrl = input<string | null>(null);
  /** The take's audio, drawn below the player so problems are easy to spot. */
  readonly takeAudio = input<Blob | null>(null);
  readonly takeAccepted = input(false);
  readonly tooShort = input(false);

  readonly toggleRecording = output<void>();
  readonly accept = output<void>();
  readonly reRecord = output<void>();
  /** Emits the speaker's optional reason for skipping. */
  readonly skip = output<string>();

  protected readonly maxSkipReasonLength = MAX_SKIP_REASON_LENGTH;
  protected readonly showSkipReason = signal(false);

  protected toggleSkipReason(): void {
    this.showSkipReason.update((shown) => !shown);
  }

  protected confirmSkip(reason: string): void {
    this.skip.emit(reason.trim());
    this.showSkipReason.set(false);
  }
}
