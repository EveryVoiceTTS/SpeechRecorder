import { Service, signal } from '@angular/core';

import { encodeWav } from '../audio/wav';

export type RecorderState = 'idle' | 'recording' | 'stopped';

export interface RecordingResult {
  /** Lossless 16-bit mono WAV at `sampleRate`. */
  blob: Blob;
  durationMs: number;
  sampleRate: number;
}

/**
 * What the browser actually gave us for the microphone, for the Record page's
 * "Microphone details" sanity check.
 */
export interface MicrophoneInfo {
  /** The input device's name (e.g. "MacBook Pro Microphone" or an audio interface). */
  deviceLabel: string;
  /** The rate the input device reports, if the browser says (some don't). */
  inputSampleRate: number | null;
  /** The rate audio is captured at, which matches the input when it's known. */
  captureSampleRate: number;
  /** The community's configured `recording.sampling_rate`. */
  configuredSampleRate: number;
  /** The rate saved files use: the configured rate, or lower, never upsampled. */
  savedSampleRate: number;
  channelCount: number | null;
  /** Whether the browser applied each kind of processing (we ask for all off). */
  echoCancellation: boolean | null;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
}

/** Raw, unprocessed mono microphone input, as TTS datasets need. */
const MICROPHONE_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    channelCount: 1,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
};

/**
 * An AudioWorklet processor that passes each block of microphone samples to
 * the main thread. Loaded from a Blob URL so it needs no separate asset file.
 */
const CAPTURE_PROCESSOR = `
  class PcmCapture extends AudioWorkletProcessor {
    process(inputs) {
      const channel = inputs[0][0];
      if (channel) {
        this.port.postMessage(channel.slice(0));
      }
      return true;
    }
  }
  registerProcessor('pcm-capture', PcmCapture);
`;

/**
 * Records the microphone as lossless WAV at the community's configured
 * sampling rate (`recording.sampling_rate`), with a real-time level meter
 * (PRD 6.1).
 *
 * Raw samples are captured through an AudioWorklet at the microphone's own
 * rate (so the browser doesn't convert them), then resampled down to the
 * configured rate when recording stops. Audio is never upsampled: if the
 * microphone's rate is below the configured one, files are saved at the
 * microphone's rate. The microphone and its rate are re-read for every
 * recording, so a newly connected audio interface or a changed system rate is
 * picked up on the next take. The browser's echo cancellation, noise
 * suppression, and automatic gain are turned off, so the voice is recorded as
 * the microphone hears it, as TTS datasets need.
 *
 * Assumes only one recording happens at a time app-wide, which is true for
 * this app's single-prompt-at-a-time recording flow.
 */
@Service()
export class AudioRecorderService {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private captureNode: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private levelFrame: number | null = null;
  private chunks: Float32Array[] = [];
  private targetSampleRate = 0;

  private readonly _state = signal<RecorderState>('idle');
  readonly state = this._state.asReadonly();

  /** Current input level, roughly 0-1, updated continuously while recording. */
  private readonly _level = signal(0);
  readonly level = this._level.asReadonly();

  /** Details of the microphone used for the latest recording or check. */
  private readonly _microphone = signal<MicrophoneInfo | null>(null);
  readonly microphone = this._microphone.asReadonly();

  /**
   * Starts recording. `configuredSampleRate` is the community's
   * `recording.sampling_rate`; files are saved at that rate, or at the
   * microphone's rate if it's lower.
   */
  async start(configuredSampleRate: number): Promise<void> {
    this.mediaStream = await navigator.mediaDevices.getUserMedia(MICROPHONE_CONSTRAINTS);
    this.audioContext = createCaptureContext(this.mediaStream);
    const info = describeMicrophone(this.mediaStream, this.audioContext, configuredSampleRate);
    this.targetSampleRate = info.savedSampleRate;
    this._microphone.set(info);

    const moduleUrl = URL.createObjectURL(
      new Blob([CAPTURE_PROCESSOR], { type: 'application/javascript' }),
    );
    try {
      await this.audioContext.audioWorklet.addModule(moduleUrl);
    } finally {
      URL.revokeObjectURL(moduleUrl);
    }

    const source = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.chunks = [];
    this.captureNode = new AudioWorkletNode(this.audioContext, 'pcm-capture');
    this.captureNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      this.chunks.push(event.data);
    };
    source.connect(this.captureNode);
    // The capture node outputs silence; connecting it keeps the browser processing it.
    this.captureNode.connect(this.audioContext.destination);

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 512;
    source.connect(this.analyser);

    this._state.set('recording');
    this.watchLevel();
  }

  async stop(): Promise<RecordingResult> {
    const context = this.audioContext;
    if (!context) {
      throw new Error('AudioRecorderService.stop() called before start().');
    }

    const captured = joinChunks(this.chunks);
    const nativeSampleRate = context.sampleRate;
    this.teardown();
    // Leave the recording state right away, so a second stop can't start while
    // the audio is being converted.
    this._state.set('stopped');

    const samples = await resample(captured, nativeSampleRate, this.targetSampleRate);
    return {
      blob: encodeWav(samples, this.targetSampleRate),
      durationMs: (samples.length / this.targetSampleRate) * 1000,
      sampleRate: this.targetSampleRate,
    };
  }

  /**
   * Opens the microphone just long enough to read its details, without
   * recording, for the "Microphone details" check.
   */
  async checkMicrophone(configuredSampleRate: number): Promise<MicrophoneInfo> {
    const stream = await navigator.mediaDevices.getUserMedia(MICROPHONE_CONSTRAINTS);
    const context = createCaptureContext(stream);
    try {
      const info = describeMicrophone(stream, context, configuredSampleRate);
      this._microphone.set(info);
      return info;
    } finally {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    }
  }

  /** Discards recorder state so the next prompt starts from a clean slate. */
  reset(): void {
    this.teardown();
    this.chunks = [];
    this._state.set('idle');
    this._level.set(0);
  }

  private watchLevel(): void {
    const analyser = this.analyser;
    if (!analyser) {
      return;
    }
    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (this._state() !== 'recording') {
        return;
      }
      analyser.getByteTimeDomainData(data);

      // Root-mean-square of the waveform, centred on the 128 midpoint and
      // normalized to roughly 0-1.
      let sumSquares = 0;
      for (const value of data) {
        const centered = (value - 128) / 128;
        sumSquares += centered * centered;
      }
      this._level.set(Math.sqrt(sumSquares / data.length));

      this.levelFrame = requestAnimationFrame(tick);
    };

    this.levelFrame = requestAnimationFrame(tick);
  }

  private teardown(): void {
    if (this.levelFrame !== null) {
      cancelAnimationFrame(this.levelFrame);
      this.levelFrame = null;
    }
    if (this.captureNode) {
      this.captureNode.port.onmessage = null;
      this.captureNode.disconnect();
    }
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    void this.audioContext?.close();
    this.mediaStream = null;
    this.audioContext = null;
    this.captureNode = null;
    this.analyser = null;
  }
}

function joinChunks(chunks: Float32Array[]): Float32Array {
  const joined = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  return joined;
}

/**
 * An audio context running at the microphone's own rate, so the browser
 * doesn't convert the input (a default context runs at the output device's
 * rate instead). Falls back to the default rate if the browser doesn't report
 * the microphone's rate, or won't run at it.
 */
function createCaptureContext(stream: MediaStream): AudioContext {
  const inputRate = stream.getAudioTracks()[0]?.getSettings().sampleRate;
  if (inputRate) {
    try {
      return new AudioContext({ sampleRate: inputRate });
    } catch {
      // Unsupported rate: use the default below.
    }
  }
  return new AudioContext();
}

/**
 * Whether recordings are saved below the community's rate, because the
 * microphone's rate is lower (audio is never upsampled).
 *
 * Decided 2026-12-09: such a speaker can still record, so a dataset can mix rates
 * (each clip_record stores its true rate). The Record page tells the speaker, and
 * the Export page lists how many clips there are at each rate, so the coordinator
 * knows before training; EveryVoice resamples when preprocessing.
 */
export function savedBelowConfiguredRate(info: MicrophoneInfo | null): boolean {
  return info !== null && info.savedSampleRate < info.configuredSampleRate;
}

function describeMicrophone(
  stream: MediaStream,
  context: AudioContext,
  configuredSampleRate: number,
): MicrophoneInfo {
  const track = stream.getAudioTracks()[0];
  const settings = track?.getSettings() ?? {};
  return {
    deviceLabel: track?.label || 'Unknown microphone',
    inputSampleRate: settings.sampleRate ?? null,
    captureSampleRate: context.sampleRate,
    configuredSampleRate,
    savedSampleRate: Math.min(configuredSampleRate, context.sampleRate),
    channelCount: settings.channelCount ?? null,
    // Newer browsers can report a mode ("all", "remote-only"), which means it's on.
    echoCancellation:
      typeof settings.echoCancellation === 'string' ? true : (settings.echoCancellation ?? null),
    noiseSuppression: settings.noiseSuppression ?? null,
    autoGainControl: settings.autoGainControl ?? null,
  };
}

/**
 * Converts samples down to a lower rate with the browser's own resampler,
 * which filters properly (better than simple interpolation). Never upsamples:
 * asking for a higher rate returns the samples unchanged.
 */
async function resample(
  samples: Float32Array,
  fromRate: number,
  toRate: number,
): Promise<Float32Array> {
  if (toRate >= fromRate || samples.length === 0) {
    return samples;
  }
  const length = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const offline = new OfflineAudioContext(1, length, toRate);
  const buffer = offline.createBuffer(1, samples.length, fromRate);
  buffer.copyToChannel(new Float32Array(samples), 0);

  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}
