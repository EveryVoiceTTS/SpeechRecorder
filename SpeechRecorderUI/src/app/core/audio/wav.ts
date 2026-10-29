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
