import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { AudioRecorderService } from '../../../core/services/audio-recorder';

export interface MicrophoneDetailsDialogData {
  /** The community's `recording.sampling_rate`. */
  configuredSampleRate: number;
}

/**
 * A sanity check of what the browser is actually giving us: which microphone,
 * at what sample rate, what rate files are saved at, and whether the
 * browser's processing (echo cancellation and so on) is really off. Details
 * come from the latest recording, or from "Check microphone".
 */
@Component({
  selector: 'app-microphone-details-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  templateUrl: './microphone-details-dialog.html',
  styleUrl: './microphone-details-dialog.scss',
})
export class MicrophoneDetailsDialog {
  private readonly recorder = inject(AudioRecorderService);
  protected readonly data = inject<MicrophoneDetailsDialogData>(MAT_DIALOG_DATA);

  protected readonly info = this.recorder.microphone;
  protected readonly checking = signal(false);
  protected readonly checkError = signal<string | null>(null);
  protected readonly recording = computed(() => this.recorder.state() === 'recording');

  /** True when files are saved below the configured rate (the microphone's rate is lower). */
  protected readonly belowConfigured = computed(() => {
    const info = this.info();
    return info !== null && info.savedSampleRate < info.configuredSampleRate;
  });

  protected async check(): Promise<void> {
    this.checking.set(true);
    this.checkError.set(null);
    try {
      await this.recorder.checkMicrophone(this.data.configuredSampleRate);
    } catch {
      this.checkError.set(
        "Couldn't use your microphone. Check that this site is allowed to use it.",
      );
    } finally {
      this.checking.set(false);
    }
  }

  /** "Off", "On", or "Not reported by this browser". */
  protected processing(value: boolean | null): string {
    if (value === null) {
      return 'Not reported by this browser';
    }
    return value ? 'On' : 'Off';
  }

  protected rate(hz: number | null): string {
    return hz === null ? 'Not reported by this browser' : `${hz.toLocaleString()} Hz`;
  }
}
