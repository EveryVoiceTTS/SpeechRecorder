import { Service, signal } from '@angular/core';

export type RecorderState = 'idle' | 'recording' | 'stopped';

export interface RecordingResult {
  blob: Blob;
  durationMs: number;
}

/**
 * Wraps the browser's mic capture APIs (getUserMedia + MediaRecorder) and a
 * real-time level meter (AnalyserNode), per PRD 6.1.
 *
 * Assumes only one recording happens at a time app-wide, which is true for
 * this app's single-sentence-at-a-time recording flow.
 */
@Service()
export class AudioRecorderService {
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private levelFrame: number | null = null;
  private chunks: Blob[] = [];
  private recordingStartedAt = 0;

  private readonly _state = signal<RecorderState>('idle');
  readonly state = this._state.asReadonly();

  /** Current input level, roughly 0-1, updated continuously while recording. */
  private readonly _level = signal(0);
  readonly level = this._level.asReadonly();

  async start(): Promise<void> {
    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });

    this.audioContext = new AudioContext();
    const source = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 512;
    source.connect(this.analyser);

    this.chunks = [];
    this.mediaRecorder = new MediaRecorder(this.mediaStream);
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.mediaRecorder.start();
    this.recordingStartedAt = performance.now();
    this._state.set('recording');
    this.watchLevel();
  }

  async stop(): Promise<RecordingResult> {
    const recorder = this.mediaRecorder;
    if (!recorder) {
      throw new Error('AudioRecorderService.stop() called before start().');
    }

    const durationMs = performance.now() - this.recordingStartedAt;
    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(this.chunks, { type: recorder.mimeType }));
      recorder.stop();
    });

    this.teardown();
    this._state.set('stopped');
    return { blob, durationMs };
  }

  /** Discards recorder state so the next sentence starts from a clean slate. */
  reset(): void {
    this.teardown();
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
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    void this.audioContext?.close();
    this.mediaStream = null;
    this.mediaRecorder = null;
    this.audioContext = null;
    this.analyser = null;
  }
}
