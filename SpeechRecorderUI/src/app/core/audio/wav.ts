/** Bytes in a canonical WAV header (RIFF + "fmt " + "data" chunk headers). */
const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2; // 16-bit PCM

/**
 * Encodes mono audio samples (floats from -1 to 1, as the Web Audio API
 * produces) as a lossless 16-bit PCM WAV file.
 */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  const view = new DataView(new ArrayBuffer(HEADER_BYTES + dataBytes));

  writeText(view, 0, 'RIFF');
  view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true); // size of everything after this field
  writeText(view, 8, 'WAVE');

  writeText(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // size of the fmt chunk
  view.setUint16(20, 1, true); // format: PCM
  view.setUint16(22, 1, true); // channels: mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true); // byte rate
  view.setUint16(32, BYTES_PER_SAMPLE, true); // block align
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true); // bits per sample

  writeText(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    // Negative values scale to -32768, positive ones to 32767.
    const value = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(HEADER_BYTES + i * BYTES_PER_SAMPLE, Math.round(value), true);
  });

  return new Blob([view.buffer], { type: 'audio/wav' });
}

function writeText(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/** Decoded WAV audio: the first channel's samples, from -1 to 1. */
export interface DecodedWav {
  samples: Float32Array;
  sampleRate: number;
}

/**
 * Reads a 16-bit PCM WAV file, as `encodeWav` writes them (added 2026-12-08,
 * for drawing recordings). It walks the RIFF chunks rather than assuming a
 * 44-byte header, so files from other tools work too. With several channels,
 * only the first is read. Returns null for anything else (e.g. compressed or
 * 24-bit audio).
 */
export function decodeWav(buffer: ArrayBuffer): DecodedWav | null {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || readText(view, 0) !== 'RIFF' || readText(view, 8) !== 'WAVE') {
    return null;
  }

  let format: { channels: number; sampleRate: number; bitsPerSample: number } | null = null;
  let offset = 12;
  while (offset + 8 <= view.byteLength) {
    const id = readText(view, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;

    if (id === 'fmt ') {
      if (view.getUint16(body, true) !== 1) return null; // not PCM
      format = {
        channels: view.getUint16(body + 2, true),
        sampleRate: view.getUint32(body + 4, true),
        bitsPerSample: view.getUint16(body + 14, true),
      };
    } else if (id === 'data') {
      if (!format || format.bitsPerSample !== 16) return null;
      const frameBytes = BYTES_PER_SAMPLE * format.channels;
      const available = Math.min(size, view.byteLength - body);
      const samples = new Float32Array(Math.floor(available / frameBytes));
      for (let i = 0; i < samples.length; i++) {
        samples[i] = view.getInt16(body + i * frameBytes, true) / 0x8000;
      }
      return { samples, sampleRate: format.sampleRate };
    }
    offset = body + size + (size % 2); // chunks are padded to an even length
  }
  return null;
}

function readText(view: DataView, offset: number): string {
  return String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(offset + i)));
}
