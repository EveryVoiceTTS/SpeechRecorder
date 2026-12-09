import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { peakLevel, spectrogram, waveformPeaks } from '../../core/audio/audio-analysis';
import { decodeWav } from '../../core/audio/wav';
import { drawSpectrogram, drawWaveform } from './draw';

/** Below this peak level, a recording counts as very quiet. */
const QUIET_LEVEL = 0.1;

/** How far the arrow keys move the playback position, in seconds. */
const SEEK_STEP_SECONDS = 0.5;

/**
 * A picture of a recording (added 2026-12-08), so problems are easy to see:
 * a waveform (loudness: clipping, very quiet recordings, noise between words)
 * or, on request, a spectrogram in its place (pitch over time: steady hum
 * shows as horizontal lines, hiss as haze across the top). A sentence below
 * says the same in words, for screen readers and anyone unsure how to read
 * them.
 *
 * Used on the Record page after each take, and on the Review page in a
 * clip's waveform row (`ClipWaveform`, 2026-12-08).
 *
 * Given `src` too, it's also the player (2026-12-08): a play button, and the
 * picture doubles as the position bar (click or drag to move, or the arrow
 * keys when it has focus). It replaces the browser's own audio controls,
 * which looked out of place. The Record page uses it this way; the Review
 * page shows the picture only, under its own player.
 */
@Component({
  selector: 'app-audio-view',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatTooltipModule],
  templateUrl: './audio-view.html',
  styleUrl: './audio-view.scss',
})
export class AudioView {
  /** A WAV recording to draw, or null to draw nothing. */
  readonly audio = input<Blob | null>(null);
  /** The same recording's URL, to play it here. Without one, there's no play button. */
  readonly src = input<string | null>(null);
  /** What screen readers call the whole player. */
  readonly label = input('Recording');

  protected readonly decoded = resource({
    params: () => this.audio() ?? undefined,
    loader: async ({ params }) => decodeWav(await params.arrayBuffer()),
  });
  protected readonly showSpectrogram = signal(false);

  protected readonly peaks = computed(() => {
    const audio = this.decoded.value();
    return audio ? waveformPeaks(audio.samples, WAVEFORM_COLUMNS) : null;
  });

  /** The recording's length and loudness, with a tip when something's off. */
  protected readonly summary = computed(() => {
    const audio = this.decoded.value();
    const peaks = this.peaks();
    if (!audio || !peaks) return null;
    const seconds = (audio.samples.length / audio.sampleRate).toFixed(1);
    const peak = Math.round(peakLevel(audio.samples) * 100);
    const facts = `${seconds} seconds, loudest point ${peak}%.`;
    if (peaks.some((column) => column.clipped)) {
      return {
        facts,
        warning:
          'Parts are too loud (clipped, shown in red). Try moving back from the microphone a little.',
      };
    }
    if (peak < QUIET_LEVEL * 100) {
      return { facts, warning: 'It is very quiet. Try moving closer to the microphone.' };
    }
    return { facts, warning: null };
  });

  // Playback, when there's a `src`.
  protected readonly playing = signal(false);
  /** Where playback is, in seconds. */
  protected readonly position = signal(0);
  /** The length in seconds, as the audio element reports it once loaded. */
  private readonly mediaDuration = signal(0);
  protected readonly duration = computed(() => {
    const audio = this.decoded.value();
    return this.mediaDuration() || (audio ? audio.samples.length / audio.sampleRate : 0);
  });
  /** How much has been played, from 0 to 1. */
  protected readonly progress = computed(() =>
    this.duration() > 0 ? Math.min(1, this.position() / this.duration()) : 0,
  );
  protected readonly positionText = computed(
    () => `${formatTime(this.position())} of ${formatTime(this.duration())}`,
  );
  protected readonly formatTime = formatTime;

  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');
  private readonly waveformCanvas = viewChild<ElementRef<HTMLCanvasElement>>('waveform');
  private readonly spectrogramCanvas = viewChild<ElementRef<HTMLCanvasElement>>('spectrogram');
  /** The animation frame that moves the position while playing. */
  private frame = 0;

  constructor() {
    effect(() => {
      const canvas = this.waveformCanvas()?.nativeElement;
      const peaks = this.peaks();
      if (canvas && peaks) drawWaveform(canvas, peaks);
    });
    effect(() => {
      const canvas = this.spectrogramCanvas()?.nativeElement;
      const audio = this.decoded.value();
      if (canvas && audio) {
        drawSpectrogram(canvas, spectrogram(audio.samples, SPECTROGRAM_COLUMNS));
      }
    });
    // A new recording starts from the beginning.
    effect(() => {
      this.src();
      this.position.set(0);
      this.mediaDuration.set(0);
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  /** Plays or pauses (the Record page's P shortcut uses this too). */
  togglePlayback(): void {
    const player = this.player()?.nativeElement;
    if (!player) return;
    if (player.paused) {
      void player.play().catch(() => this.playing.set(false));
    } else {
      player.pause();
    }
  }

  protected onLoadedMetadata(player: HTMLAudioElement): void {
    if (Number.isFinite(player.duration)) {
      this.mediaDuration.set(player.duration);
    }
  }

  protected onPlay(player: HTMLAudioElement): void {
    this.playing.set(true);
    // `timeupdate` fires only a few times a second; follow every frame instead,
    // so the position moves smoothly.
    const follow = () => {
      this.position.set(player.currentTime);
      this.frame = requestAnimationFrame(follow);
    };
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(follow);
  }

  protected onPause(player: HTMLAudioElement): void {
    this.playing.set(false);
    cancelAnimationFrame(this.frame);
    this.position.set(player.currentTime);
  }

  /** Back to the start once it's played through. */
  protected onEnded(player: HTMLAudioElement): void {
    this.onPause(player);
    this.seek(0);
  }

  protected onPointerDown(event: PointerEvent): void {
    const picture = event.currentTarget as HTMLElement;
    picture.setPointerCapture(event.pointerId);
    this.seekToPointer(event, picture);
  }

  /** Dragging keeps moving the position until the button is let go. */
  protected onPointerMove(event: PointerEvent): void {
    const picture = event.currentTarget as HTMLElement;
    if (picture.hasPointerCapture(event.pointerId)) {
      this.seekToPointer(event, picture);
    }
  }

  protected onSliderKeydown(event: KeyboardEvent): void {
    const position = this.position();
    const target = {
      ArrowLeft: position - SEEK_STEP_SECONDS,
      ArrowDown: position - SEEK_STEP_SECONDS,
      ArrowRight: position + SEEK_STEP_SECONDS,
      ArrowUp: position + SEEK_STEP_SECONDS,
      Home: 0,
      End: this.duration(),
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      this.seek(target);
    }
  }

  private seekToPointer(event: PointerEvent, picture: HTMLElement): void {
    const box = picture.getBoundingClientRect();
    this.seek(((event.clientX - box.left) / box.width) * this.duration());
  }

  private seek(seconds: number): void {
    const time = Math.max(0, Math.min(this.duration(), seconds));
    const player = this.player()?.nativeElement;
    if (player) {
      player.currentTime = time;
    }
    this.position.set(time);
  }
}

/** "0:05", "1:30". */
function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The canvases' drawing widths; CSS stretches them to the space available. */
const WAVEFORM_COLUMNS = 600;
const SPECTROGRAM_COLUMNS = 300;
