import { Component, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { RecorderState } from '../../../core/services/audio-recorder';

/**
 * Record / stop / playback / submit / re-record / skip controls for the
 * current sentence (PRD 5.1, 6.1). Purely presentational -- all recording
 * and persistence happens in the parent RecordPage.
 */
@Component({
  selector: 'app-recording-controls',
  imports: [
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
  readonly recorderState = input.required<RecorderState>();
  readonly level = input(0);
  readonly pendingClipUrl = input<string | null>(null);
  readonly tooShort = input(false);

  readonly record = output<void>();
  readonly stop = output<void>();
  readonly submit = output<void>();
  readonly reRecord = output<void>();
  readonly skip = output<string>();

  protected readonly showSkipReason = signal(false);

  protected toggleSkipReason(): void {
    this.showSkipReason.update((shown) => !shown);
  }

  protected confirmSkip(reason: string): void {
    this.skip.emit(reason.trim());
    this.showSkipReason.set(false);
  }
}
