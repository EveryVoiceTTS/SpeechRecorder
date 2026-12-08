/**
 * Measurements for drawing a recording (added 2026-12-08), so speakers and
 * reviewers can see problems: clipping and quiet recordings in the waveform,
 * steady hum and hiss in the spectrogram. Plain functions on samples from -1
 * to 1, so they're easy to test; `AudioView` draws the results.
 */

/** The quietest and loudest sample in one column of the waveform. */
export interface Peak {
  min: number;
  max: number;
  /** True if a sample in this column is at (or next to) full scale. */
  clipped: boolean;
}

/** A sample this close to full scale counts as clipped. */
export const CLIPPING_LEVEL = 0.99;

/** Splits the samples into `columns` equal parts and finds each one's range. */
export function waveformPeaks(samples: Float32Array, columns: number): Peak[] {
  const peaks: Peak[] = [];
  const perColumn = samples.length / columns;
  for (let column = 0; column < columns; column++) {
    const start = Math.floor(column * perColumn);
    const end = Math.max(start + 1, Math.floor((column + 1) * perColumn));
    let min = 0;
    let max = 0;
    for (let i = start; i < end && i < samples.length; i++) {
      min = Math.min(min, samples[i]);
      max = Math.max(max, samples[i]);
    }
    peaks.push({ min, max, clipped: Math.max(-min, max) >= CLIPPING_LEVEL });
  }
  return peaks;
}

/** The loudest sample's level, 0 to 1. */
export function peakLevel(samples: Float32Array): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return peak;
}

/**
 * A spectrogram: for each of `columns` moments, how loud each frequency is,
 * in decibels (0 is the loudest point in the recording). `rows` run from the
 * lowest frequency to the highest (half the sample rate).
 */
export interface Spectrogram {
  /** columns × rows values, column by column. */
  decibels: Float32Array;
  columns: number;
  rows: number;
}

/** Window length for each moment, in samples (a power of two, for the FFT). */
const FFT_SIZE = 512;

export function spectrogram(samples: Float32Array, columns: number): Spectrogram {
  const rows = FFT_SIZE / 2;
  const decibels = new Float32Array(columns * rows);
  const window = hannWindow(FFT_SIZE);
  const real = new Float32Array(FFT_SIZE);
  const imaginary = new Float32Array(FFT_SIZE);
  const step = Math.max(0, samples.length - FFT_SIZE) / Math.max(1, columns - 1);

  let loudest = -Infinity;
  for (let column = 0; column < columns; column++) {
    const start = Math.round(column * step);
    for (let i = 0; i < FFT_SIZE; i++) {
      real[i] = (samples[start + i] ?? 0) * window[i];
      imaginary[i] = 0;
    }
    fft(real, imaginary);
    for (let row = 0; row < rows; row++) {
      const power = real[row] ** 2 + imaginary[row] ** 2;
      const value = 10 * Math.log10(power + 1e-12);
      decibels[column * rows + row] = value;
      loudest = Math.max(loudest, value);
    }
  }
  for (let i = 0; i < decibels.length; i++) decibels[i] -= loudest;
  return { decibels, columns, rows };
}

function hannWindow(size: number): Float32Array {
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return window;
}

/**
 * An in-place radix-2 fast Fourier transform. `real` and `imaginary` must
 * have the same power-of-two length.
 */
export function fft(real: Float32Array, imaginary: Float32Array): void {
  const n = real.length;
  // Reorder by bit-reversed index.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }
  // Combine ever-larger halves.
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const cos = Math.cos(angle * k);
        const sin = Math.sin(angle * k);
        const a = start + k;
        const b = a + size / 2;
        const tr = real[b] * cos - imaginary[b] * sin;
        const ti = real[b] * sin + imaginary[b] * cos;
        real[b] = real[a] - tr;
        imaginary[b] = imaginary[a] - ti;
        real[a] += tr;
        imaginary[a] += ti;
      }
    }
  }
}
