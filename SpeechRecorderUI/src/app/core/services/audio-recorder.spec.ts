import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AudioRecorderService } from './audio-recorder';

/**
 * jsdom has no microphone or Web Audio, so these tests stand in a microphone
 * reporting `settings`, and an AudioContext that runs at whatever rate it's
 * asked for (or 44100 by default, like a typical output device).
 * Capture in a real browser is covered by the Playwright tests (e2e/), with
 * Chromium's fake microphone.
 * TODO: test resampling between real rates (e.g. a 44.1 kHz microphone saved
 * at 48 kHz) in a browser; the fake microphone runs at one rate.
 */
function fakeMicrophone(settings: MediaTrackSettings, label = 'Test Interface') {
  const stop = vi.fn();
  const track = { label, getSettings: () => settings, stop };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => ({
        getAudioTracks: () => [track],
        getTracks: () => [track],
      })),
    },
  });
  vi.stubGlobal(
    'AudioContext',
    class {
      readonly sampleRate: number;
      constructor(options?: { sampleRate?: number }) {
        this.sampleRate = options?.sampleRate ?? 44100;
      }
      close = vi.fn(async () => undefined);
    },
  );
  return { stop };
}

describe('AudioRecorderService', () => {
  let service: AudioRecorderService;

  beforeEach(() => {
    service = TestBed.inject(AudioRecorderService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts idle', () => {
    expect(service.state()).toBe('idle');
    expect(service.microphone()).toBeNull();
  });

  it("captures at the microphone's own rate, not the output device's", async () => {
    fakeMicrophone({ sampleRate: 96000, channelCount: 1 });

    const info = await service.checkMicrophone(48000);

    expect(info.inputSampleRate).toBe(96000);
    expect(info.captureSampleRate).toBe(96000);
    expect(info.savedSampleRate).toBe(48000);
  });

  it('never saves above the microphone rate, even if the config asks for more', async () => {
    fakeMicrophone({ sampleRate: 48000 });

    const info = await service.checkMicrophone(96000);

    expect(info.savedSampleRate).toBe(48000);
    expect(info.configuredSampleRate).toBe(96000);
  });

  it("falls back to the default rate when the browser doesn't report the microphone's", async () => {
    fakeMicrophone({});

    const info = await service.checkMicrophone(48000);

    expect(info.inputSampleRate).toBeNull();
    expect(info.captureSampleRate).toBe(44100);
    expect(info.savedSampleRate).toBe(44100);
  });

  it('reports the processing the browser applied, and releases the microphone', async () => {
    const { stop } = fakeMicrophone({
      sampleRate: 48000,
      echoCancellation: false,
      noiseSuppression: true,
      autoGainControl: false,
    });

    const info = await service.checkMicrophone(48000);

    expect(info.deviceLabel).toBe('Test Interface');
    expect(info.echoCancellation).toBe(false);
    expect(info.noiseSuppression).toBe(true);
    expect(stop).toHaveBeenCalled();
    expect(service.microphone()).toEqual(info);
  });
});
