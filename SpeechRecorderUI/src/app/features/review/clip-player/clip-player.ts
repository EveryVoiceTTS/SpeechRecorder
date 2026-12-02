import { Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';

type PlayerState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'playing'; url: string }
  | { kind: 'error'; message: string };

/**
 * Plays one clip for a reviewer (PRD 6.4). The audio link is fetched only when
 * the reviewer presses play: the storage broker signs it for a few minutes, so
 * links aren't fetched for every row, and an expired one is fetched again.
 *
 * TODO: a waveform view (PRD 6.4).
 */
@Component({
  selector: 'app-clip-player',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatTooltipModule],
  template: `
    @switch (state().kind) {
      @case ('playing') {
        <audio
          class="clip-player__audio"
          controls
          autoplay
          [src]="playingUrl()"
          [attr.aria-label]="'Recording of prompt ' + label()"
          (error)="onAudioError()"
        ></audio>
      }
      @case ('loading') {
        <mat-spinner diameter="24" aria-label="Loading the recording" />
      }
      @default {
        <button
          type="button"
          matIconButton
          [matTooltip]="errorMessage() ?? 'Play'"
          [attr.aria-label]="(errorMessage() ?? 'Play') + ': recording of prompt ' + label()"
          (click)="play()"
        >
          <mat-icon>{{ errorMessage() ? 'error' : 'play_arrow' }}</mat-icon>
        </button>
      }
    }
  `,
  styles: `
    .clip-player__audio {
      width: 16rem;
      max-width: 100%;
    }
  `,
})
export class ClipPlayer {
  private readonly storage = inject(STORAGE_ADAPTOR);

  readonly clipId = input.required<string>();
  /** Names the recording for screen readers, e.g. the prompt number. */
  readonly label = input.required<string>();

  protected readonly state = signal<PlayerState>({ kind: 'idle' });

  protected playingUrl(): string {
    const state = this.state();
    return state.kind === 'playing' ? state.url : '';
  }

  protected errorMessage(): string | null {
    const state = this.state();
    return state.kind === 'error' ? state.message : null;
  }

  protected async play(): Promise<void> {
    if (!this.storage.getRecordingUrl) {
      this.state.set({ kind: 'error', message: "This storage can't play recordings back" });
      return;
    }
    this.state.set({ kind: 'loading' });
    try {
      const url = await this.storage.getRecordingUrl(this.clipId());
      this.state.set({ kind: 'playing', url });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.state.set({ kind: 'error', message });
    }
  }

  /** The link expired or the file couldn't be read: offer to try again. */
  protected onAudioError(): void {
    this.state.set({ kind: 'error', message: "Couldn't play the recording. Try again" });
  }
}
