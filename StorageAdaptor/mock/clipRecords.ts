import type { ClipRecord } from "../src/types.js";

// Minimal 44-byte WAV header + 200 bytes of silent PCM (16-bit mono, 48000 Hz).
// This is a placeholder — real audioData would be a full WAV buffer from the recorder.
function silentWav(): Buffer {
  const sampleRate = 48000;
  const numSamples = 100;
  const byteRate = sampleRate * 2; // 16-bit mono
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize, 0);

  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);         // PCM chunk size
  buf.writeUInt16LE(1, 20);          // PCM format
  buf.writeUInt16LE(1, 22);          // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(2, 32);          // block align
  buf.writeUInt16LE(16, 34);         // bits per sample
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);

  return buf;
}

export const mockClipRecords: ClipRecord[] = [
  {
    clipId: "clip-001",
    sentenceId: "sent-001",
    speakerId: "speaker-001",
    audioData: silentWav(),
    durationMs: 2340,
    sampleRate: 48000,
    recordedAt: new Date("2026-05-01T10:15:00Z"),
  },
  {
    clipId: "clip-002",
    sentenceId: "sent-002",
    speakerId: "speaker-001",
    audioData: silentWav(),
    durationMs: 1870,
    sampleRate: 48000,
    recordedAt: new Date("2026-05-01T10:16:12Z"),
  },
  {
    clipId: "clip-003",
    sentenceId: "sent-001",
    speakerId: "speaker-002",
    audioData: silentWav(),
    durationMs: 2610,
    sampleRate: 48000,
    recordedAt: new Date("2026-05-02T14:03:45Z"),
  },
  {
    clipId: "clip-004",
    sentenceId: "sent-003",
    speakerId: "speaker-002",
    audioData: silentWav(),
    durationMs: 3120,
    sampleRate: 48000,
    recordedAt: new Date("2026-05-02T14:05:01Z"),
  },
  {
    clipId: "clip-005",
    sentenceId: "sent-004",
    speakerId: "speaker-003",
    audioData: silentWav(),
    durationMs: 1990,
    sampleRate: 48000,
    recordedAt: new Date("2026-05-03T09:44:22Z"),
  },
];
