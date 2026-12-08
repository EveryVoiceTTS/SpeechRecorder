import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSliderModule } from '@angular/material/slider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RecordingNotFoundError } from '@speech-recorder/storage-adaptor';

import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';

type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

/**
 * Plays one clip for a reviewer (PRD 6.4): a play/pause button, a seek bar and
 * the time, instead of the browser's own audio controls, which are cramped in a
 * table row. The seek bar is a Material slider, so it can be clicked, dragged,
 * or moved with the arrow keys, Home and End.
 *
 * The audio link is fetched only when the reviewer first presses play: the
 * storage broker signs it for a few minutes, so links aren't fetched for every
 * row. If it has expired, the next press fetches a new one.
 *
 * The waveform is shown separately, in a row under the clip (`ClipWaveform`).
 */
@Component({
  selector: 'app-clip-player',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSliderModule,
    MatTooltipModule,
  ],
  // The slider eases every change, so with an update each frame it would trail
  // the audio. Material animations are off in this component.
  providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
  template: `
    <div class="clip-player">
      @if (state() === 'loading') {
        <mat-spinner
          class="clip-player__spinner"
          diameter="24"
          aria-label="Loading the recording"
        />
      } @else {
        <button
          type="button"
          matIconButton
          [matTooltip]="errorMessage() ?? ''"
          [attr.aria-label]="buttonLabel()"
          (click)="toggle()"
        >
          <mat-icon>{{ icon() }}</mat-icon>
        </button>
      }
      <div class="clip-player__track">
        <mat-slider
          class="clip-player__seek"
          [max]="lengthSeconds()"
          step="0.01"
          [displayWith]="formatTime"
        >
          <input
            matSliderThumb
            [value]="position()"
            [attr.aria-label]="'Position in the recording of prompt ' + label()"
            (dragStart)="dragging = true"
            (dragEnd)="dragging = false"
            (valueChange)="seek($event)"
          />
        </mat-slider>
        <span class="clip-player__time">
          @if (errorMessage(); as message) {
            {{ message }}
          } @else {
            {{ elapsed() }} / {{ total() }}
          }
        </span>
      </div>
    </div>
  `,
  styles: `
    .clip-player {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      width: 14rem;
    }
    .clip-player__spinner {
      margin: 0.75rem;
    }
    .clip-player__track {
      display: flex;
      flex: 1;
      flex-direction: column;
    }
    .clip-player__seek {
      margin: 0 0.5rem;
    }
    .clip-player__time {
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class ClipPlayer {
  private readonly storage = inject(STORAGE_ADAPTOR);
  private readonly audio = new Audio();

  readonly clipId = input.required<string>();
  /** Names the recording for screen readers, e.g. the prompt number. */
  readonly label = input.required<string>();
  readonly durationMs = input.required<number>();
  /** The clip has a record but no audio in storage. */
  readonly audioMissing = output<void>();

  protected readonly state = signal<PlayerState>('idle');
  protected readonly errorMessage = signal<string | null>(null);
  private hasLink = false;
  /** The pending animation frame while the position is being followed. */
  private frame = 0;
  /** While the reviewer drags the slider, playback doesn't move it. */
  protected dragging = false;

  protected readonly formatTime = formatTime;
  protected readonly lengthSeconds = computed(() => this.durationMs() / 1000);
  protected readonly position = signal(0);
  protected readonly elapsed = computed(() => formatTime(this.position()));
  protected readonly total = computed(() => formatTime(this.lengthSeconds()));
  protected readonly icon = computed(() => {
    switch (this.state()) {
      case 'playing':
        return 'pause';
      case 'ended':
        return 'replay';
      case 'error':
        return 'error';
      default:
        return 'play_arrow';
    }
  });
  protected readonly buttonLabel = computed(() => {
    const action = this.state() === 'playing' ? 'Pause' : 'Play';
    return `${action} the recording of prompt ${this.label()}`;
  });

  constructor() {
    // The audio's own `timeupdate` event fires only about four times a second,
    // which makes the bar jump, so the position is read every frame instead.
    this.audio.addEventListener('playing', () => this.followPosition());
    this.audio.addEventListener('pause', () => this.stopFollowing());
    this.audio.addEventListener('ended', () => {
      this.stopFollowing();
      this.position.set(this.lengthSeconds());
      this.state.set('ended');
    });
    this.audio.addEventListener('error', () => {
      this.stopFollowing();
      // Usually an expired link: fetch a new one on the next press.
      this.hasLink = false;
      this.fail("Couldn't play it. Try again.");
    });
    inject(DestroyRef).onDestroy(() => {
      this.stopFollowing();
      this.audio.pause();
      this.audio.removeAttribute('src');
    });
  }

  /** Plays or pauses; also the Review page's Space shortcut. */
  async toggle(): Promise<void> {
    if (this.state() === 'playing') {
      this.audio.pause();
      this.state.set('paused');
      return;
    }
    if (!this.hasLink) {
      // Start where the reviewer left the slider (0 unless they moved it).
      const startAt = this.state() === 'ended' ? 0 : this.position();
      if (!(await this.fetchLink())) return;
      this.audio.currentTime = startAt;
    }
    this.errorMessage.set(null);
    this.state.set('playing');
    try {
      await this.audio.play();
    } catch {
      // The element's own error event explains a broken file; this covers
      // the browser refusing to play at all.
      if (this.state() === 'playing') this.fail("Couldn't play it. Try again.");
    }
  }

  /**
   * Moves playback to `seconds`. Before the first play, it only moves the
   * slider; playback then starts from there.
   */
  protected seek(seconds: number): void {
    this.dragging = false;
    this.position.set(seconds);
    if (this.hasLink) {
      this.audio.currentTime = seconds;
    }
    if (this.state() === 'ended') {
      this.state.set('paused');
    }
  }

  private followPosition(): void {
    cancelAnimationFrame(this.frame);
    const step = () => {
      if (!this.dragging) this.position.set(this.audio.currentTime);
      this.frame = requestAnimationFrame(step);
    };
    step();
  }

  private stopFollowing(): void {
    cancelAnimationFrame(this.frame);
    this.position.set(this.audio.currentTime);
  }

  private async fetchLink(): Promise<boolean> {
    if (!this.storage.getRecordingUrl) {
      this.fail("This storage can't play recordings back.");
      return false;
    }
    this.state.set('loading');
    try {
      this.audio.src = await this.storage.getRecordingUrl(this.clipId());
      this.hasLink = true;
      return true;
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error));
      if (error instanceof RecordingNotFoundError) {
        this.audioMissing.emit();
      }
      return false;
    }
  }

  private fail(message: string): void {
    this.errorMessage.set(message);
    this.state.set('error');
  }
}

/** 65.2 seconds as "1:05". */
function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
