import {
  Component,
  computed,
  effect,
  ElementRef,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { peakLevel, spectrogram, waveformPeaks } from '../../core/audio/audio-analysis';
import { decodeWav } from '../../core/audio/wav';
import { drawSpectrogram, drawWaveform } from './draw';

/** Below this peak level, a recording counts as very quiet. */
const QUIET_LEVEL = 0.1;

/**
 * A picture of a recording (added 2026-12-08), so problems are easy to see:
 * a waveform (loudness: clipping, very quiet recordings, noise between words)
 * and, on request, a spectrogram (pitch over time: steady hum shows as
 * horizontal lines, hiss as haze across the top). A sentence below says the
 * same in words, for screen readers and anyone unsure how to read them.
 *
 * Used on the Record page after each take, and on the Review page in a
 * clip's waveform row (`ClipWaveform`, 2026-12-08).
 */
@Component({
  selector: 'app-audio-view',
  imports: [MatSlideToggleModule],
  templateUrl: './audio-view.html',
  styleUrl: './audio-view.scss',
})
export class AudioView {
  /** A WAV recording, or null to show nothing. */
  readonly audio = input<Blob | null>(null);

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

  private readonly waveformCanvas = viewChild<ElementRef<HTMLCanvasElement>>('waveform');
  private readonly spectrogramCanvas = viewChild<ElementRef<HTMLCanvasElement>>('spectrogram');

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
  }
}

/** The canvases' drawing widths; CSS stretches them to the space available. */
const WAVEFORM_COLUMNS = 600;
const SPECTROGRAM_COLUMNS = 300;
