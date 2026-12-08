import { ComponentFixture, TestBed } from '@angular/core/testing';

import { encodeWav } from '../../core/audio/wav';
import { AudioView } from './audio-view';

describe('AudioView', () => {
  let fixture: ComponentFixture<AudioView>;

  async function show(audio: Blob | null): Promise<HTMLElement> {
    fixture = TestBed.createComponent(AudioView);
    fixture.componentRef.setInput('audio', audio);
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  /** One second at 8 kHz, at the given level. */
  function recording(level: number): Blob {
    const samples = new Float32Array(8000).map((_, i) => level * Math.sin(i / 5));
    return encodeWav(samples, 8000);
  }

  it('shows nothing without a recording', async () => {
    const view = await show(null);
    expect(view.textContent?.trim()).toBe('');
  });

  it('describes the recording, with a waveform', async () => {
    const view = await show(recording(0.5));
    expect(view.querySelector('canvas[aria-label="Waveform of the recording"]')).toBeTruthy();
    expect(view.textContent).toContain('1.0 seconds, loudest point 50%.');
    expect(view.querySelector('.audio-view__warning')).toBeNull();
  });

  it('warns about clipping and about very quiet recordings', async () => {
    expect((await show(recording(1))).textContent).toContain('too loud (clipped');
    expect((await show(recording(0.05))).textContent).toContain('very quiet');
  });

  it('shows the spectrogram on request', async () => {
    const view = await show(recording(0.5));
    expect(view.querySelector('canvas[aria-label^="Spectrogram"]')).toBeNull();

    view.querySelector<HTMLButtonElement>('mat-slide-toggle button')!.click();
    await fixture.whenStable();
    expect(view.querySelector('canvas[aria-label^="Spectrogram"]')).toBeTruthy();
  });

  it('says when a file cannot be drawn', async () => {
    const view = await show(new Blob(['not audio']));
    expect(view.textContent).toContain("can't be drawn");
  });
});
