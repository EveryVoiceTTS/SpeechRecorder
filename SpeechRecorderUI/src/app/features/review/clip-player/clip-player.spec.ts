import { TestBed } from '@angular/core/testing';
import { StorageAdaptor } from '@speech-recorder/storage-adaptor';

import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { ClipPlayer } from './clip-player';

async function renderWith(storage: Partial<StorageAdaptor>) {
  TestBed.configureTestingModule({
    imports: [ClipPlayer],
    providers: [{ provide: STORAGE_ADAPTOR, useValue: storage }],
  });
  const fixture = TestBed.createComponent(ClipPlayer);
  fixture.componentRef.setInput('clipId', 'clip-1');
  fixture.componentRef.setInput('label', '#7');
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const press = async () => {
    element.querySelector('button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { element, press };
}

describe('ClipPlayer', () => {
  it('fetches the link only when play is pressed, then shows an audio player', async () => {
    const getRecordingUrl = vi.fn().mockResolvedValue('https://signed/clip-1.wav');
    const { element, press } = await renderWith({ getRecordingUrl });

    expect(getRecordingUrl).not.toHaveBeenCalled();
    expect(element.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Play: recording of prompt #7',
    );

    await press();

    expect(getRecordingUrl).toHaveBeenCalledWith('clip-1');
    expect(element.querySelector('audio')?.getAttribute('src')).toBe('https://signed/clip-1.wav');
  });

  it("shows the broker's reason when the audio can't be found, and lets the reviewer retry", async () => {
    const getRecordingUrl = vi
      .fn()
      .mockRejectedValue(new Error("This clip's audio isn't in storage."));
    const { element, press } = await renderWith({ getRecordingUrl });

    await press();

    const button = element.querySelector('button');
    expect(button?.getAttribute('aria-label')).toContain("This clip's audio isn't in storage.");
    expect(button?.textContent).toContain('error');
  });

  it('explains when the storage has no playback', async () => {
    const { element, press } = await renderWith({});

    await press();

    expect(element.querySelector('button')?.getAttribute('aria-label')).toContain(
      "can't play recordings back",
    );
  });
});
