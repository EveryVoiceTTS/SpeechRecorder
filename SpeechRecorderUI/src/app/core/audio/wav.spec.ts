import { decodeWav, encodeWav } from './wav';

async function readWav(blob: Blob): Promise<DataView> {
  return new DataView(await blob.arrayBuffer());
}

function text(view: DataView, offset: number, length: number): string {
  return String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(offset + i)));
}

describe('encodeWav', () => {
  it('writes a 16-bit mono PCM header for the given sample rate', async () => {
    const blob = encodeWav(new Float32Array(100), 22050);
    const view = await readWav(blob);

    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + 100 * 2);
    expect(text(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 200);
    expect(text(view, 8, 4)).toBe('WAVE');
    expect(text(view, 12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getUint32(28, true)).toBe(44100); // byte rate
    expect(view.getUint16(32, true)).toBe(2); // block align
    expect(view.getUint16(34, true)).toBe(16); // bits per sample
    expect(text(view, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(200);
  });

  it('converts samples to 16-bit integers, clamping out-of-range values', async () => {
    const view = await readWav(encodeWav(new Float32Array([0, 1, -1, 0.5, 2, -3]), 16000));
    const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));

    expect(samples).toEqual([0, 32767, -32768, 16384, 32767, -32768]);
  });
});

describe('decodeWav', () => {
  it('reads back what encodeWav wrote', async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 0.25]);
    const decoded = decodeWav(await encodeWav(samples, 22050).arrayBuffer());

    expect(decoded?.sampleRate).toBe(22050);
    Array.from(samples).forEach((sample, i) => expect(decoded?.samples[i]).toBeCloseTo(sample, 3));
  });

  it('refuses files that are not 16-bit PCM WAV', () => {
    expect(decodeWav(new TextEncoder().encode('not a wav file').buffer)).toBeNull();
  });
});
