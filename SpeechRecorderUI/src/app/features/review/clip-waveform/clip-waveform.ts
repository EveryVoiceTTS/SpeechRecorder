import { Component, inject, input, resource } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { AudioView } from '../../../shared/audio-view/audio-view';

/**
 * A saved clip's waveform (and spectrogram, on request) for reviewers
 * (PRD 6.4, added 2026-12-08), shown in a row under the clip. The audio is
 * downloaded only when the row is opened, through the same short-lived link
 * the player uses.
 */
@Component({
  selector: 'app-clip-waveform',
  imports: [AudioView, MatProgressBarModule],
  template: `
    @if (audio.isLoading()) {
      <mat-progress-bar
        mode="indeterminate"
        [attr.aria-label]="'Loading the waveform of ' + label()"
      />
    } @else if (audio.error()) {
      <p class="clip-waveform__error" role="alert">Couldn't load the recording to draw it.</p>
    } @else {
      <app-audio-view [audio]="audio.value() ?? null" [label]="label()" />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 0.75rem 0 1rem;
    }
    .clip-waveform__error {
      color: var(--mat-sys-error);
    }
  `,
})
export class ClipWaveform {
  private readonly storage = inject(STORAGE_ADAPTOR);

  readonly clipId = input.required<string>();
  /** Names the recording for screen readers, e.g. the prompt number. */
  readonly label = input.required<string>();

  protected readonly audio = resource({
    params: () => this.clipId(),
    loader: async ({ params, abortSignal }) => {
      if (!this.storage.getRecordingUrl) {
        throw new Error("This storage can't play recordings back.");
      }
      const response = await fetch(await this.storage.getRecordingUrl(params), {
        signal: abortSignal,
      });
      if (!response.ok) throw new Error(`${response.status}`);
      return response.blob();
    },
  });
}
