import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';

import { AudioRecorderService, MicrophoneInfo } from '../../../core/services/audio-recorder';
import { MicrophoneDetailsDialog } from './microphone-details-dialog';

function microphoneInfo(overrides: Partial<MicrophoneInfo> = {}): MicrophoneInfo {
  return {
    deviceLabel: 'USB Audio Interface',
    inputSampleRate: 48000,
    captureSampleRate: 48000,
    configuredSampleRate: 48000,
    savedSampleRate: 48000,
    channelCount: 1,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    ...overrides,
  };
}

describe('MicrophoneDetailsDialog', () => {
  let fixture: ComponentFixture<MicrophoneDetailsDialog>;

  async function open(info: MicrophoneInfo | null): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [MicrophoneDetailsDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { configuredSampleRate: 48000 } },
        {
          provide: AudioRecorderService,
          useValue: { microphone: signal(info), state: signal('idle') },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(MicrophoneDetailsDialog);
    await fixture.whenStable();
  }

  it('shows the device, rates, and processing', async () => {
    await open(microphoneInfo());
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('USB Audio Interface');
    expect(text).toContain('WAV, 16-bit, mono, 48,000 Hz');
    expect(text).toContain('Off');
    expect(text).not.toContain('rather than upsampled');
  });

  it('warns when the microphone is below the configured rate', async () => {
    await open(
      microphoneInfo({
        captureSampleRate: 44100,
        configuredSampleRate: 48000,
        savedSampleRate: 44100,
      }),
    );
    expect(fixture.nativeElement.textContent).toContain('rather than upsampled');
  });

  it('offers a check before any recording', async () => {
    await open(null);
    expect(fixture.nativeElement.textContent).toContain('Check your microphone');
  });
});
