import { fft, peakLevel, spectrogram, waveformPeaks } from './audio-analysis';

/** `seconds` of a sine wave at `frequency` Hz. */
function tone(frequency: number, seconds: number, sampleRate = 16000, amplitude = 0.5) {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  samples.forEach((_, i) => {
    samples[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
  });
  return samples;
}

describe('waveformPeaks', () => {
  it('finds each column’s range and marks clipping', () => {
    const samples = new Float32Array([0.1, -0.2, 0.3, -0.4, 1, -0.1]);
    expect(waveformPeaks(samples, 3)).toEqual([
      { min: expect.closeTo(-0.2, 5), max: expect.closeTo(0.1, 5), clipped: false },
      { min: expect.closeTo(-0.4, 5), max: expect.closeTo(0.3, 5), clipped: false },
      { min: expect.closeTo(-0.1, 5), max: 1, clipped: true },
    ]);
  });

  it('copes with fewer samples than columns', () => {
    expect(waveformPeaks(new Float32Array([0.5]), 4)).toHaveLength(4);
  });
});

describe('peakLevel', () => {
  it('is the loudest sample, either way up', () => {
    expect(peakLevel(new Float32Array([0.2, -0.7, 0.5]))).toBeCloseTo(0.7);
  });
});

describe('fft', () => {
  it('puts a pure tone in its frequency bin', () => {
    const n = 64;
    const real = new Float32Array(n).map((_, i) => Math.cos((2 * Math.PI * 4 * i) / n));
    const imaginary = new Float32Array(n);
    fft(real, imaginary);
    const magnitudes = Array.from(real, (r, i) => Math.hypot(r, imaginary[i]));
    expect(magnitudes[4]).toBeCloseTo(n / 2, 3);
    expect(magnitudes[10]).toBeCloseTo(0, 3);
  });
});

describe('spectrogram', () => {
  it('shows a steady hum as one loud row', () => {
    // 1 kHz at 16 kHz: bin 1000 / (16000 / 512) = 32.
    const result = spectrogram(tone(1000, 0.5), 10);
    expect(result.rows).toBe(256);
    for (let column = 0; column < result.columns; column++) {
      const values = result.decibels.slice(column * result.rows, (column + 1) * result.rows);
      const loudestRow = values.indexOf(Math.max(...values));
      expect(loudestRow).toBe(32);
    }
    expect(Math.max(...result.decibels)).toBeCloseTo(0, 5);
  });
});
