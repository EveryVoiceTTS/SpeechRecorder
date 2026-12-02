import { TestBed } from '@angular/core/testing';
import { RecordingNotFoundError, StorageAdaptor } from '@speech-recorder/storage-adaptor';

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
  fixture.componentRef.setInput('durationMs', 5200);
  const missing = vi.fn();
  fixture.componentInstance.audioMissing.subscribe(missing);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const press = async () => {
    element.querySelector('button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const button = () => element.querySelector('button')!;
  return { element, press, button, missing };
}

describe('ClipPlayer', () => {
  let play: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    // jsdom has no media playback.
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the length before anything is fetched', async () => {
    const getRecordingUrl = vi.fn();
    const { element, button } = await renderWith({ getRecordingUrl });

    expect(getRecordingUrl).not.toHaveBeenCalled();
    expect(element.textContent).toContain('0:00 / 0:05');
    expect(button().getAttribute('aria-label')).toBe('Play the recording of prompt #7');
  });

  it('fetches the link on the first press, plays, then pauses', async () => {
    const getRecordingUrl = vi.fn().mockResolvedValue('https://signed/clip-1.wav');
    const { press, button } = await renderWith({ getRecordingUrl });

    await press();
    expect(getRecordingUrl).toHaveBeenCalledWith('clip-1');
    expect(play).toHaveBeenCalled();
    expect(button().getAttribute('aria-label')).toBe('Pause the recording of prompt #7');

    await press();
    expect(button().getAttribute('aria-label')).toBe('Play the recording of prompt #7');
    expect(getRecordingUrl).toHaveBeenCalledTimes(1);
  });

  it('seeks when the slider moves, before or during playback', async () => {
    const getRecordingUrl = vi.fn().mockResolvedValue('https://signed/clip-1.wav');
    const { element, press } = await renderWith({ getRecordingUrl });
    const slider = element.querySelector('input[matSliderThumb]') as HTMLInputElement;
    const audioTime = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set');

    // Before the first play, moving the slider sets where playback starts.
    slider.value = '2';
    slider.dispatchEvent(new Event('change'));
    await press();
    expect(audioTime).toHaveBeenLastCalledWith(2);

    // During playback, it moves the audio.
    slider.value = '4';
    slider.dispatchEvent(new Event('change'));
    expect(audioTime).toHaveBeenLastCalledWith(4);
    expect(slider.getAttribute('aria-label')).toBe('Position in the recording of prompt #7');
  });

  it('says when the audio is missing, and tells the page', async () => {
    const getRecordingUrl = vi.fn().mockRejectedValue(new RecordingNotFoundError());
    const { element, press, missing } = await renderWith({ getRecordingUrl });

    await press();

    expect(element.textContent).toContain("This clip's audio isn't in storage.");
    expect(missing).toHaveBeenCalledOnce();
    expect(play).not.toHaveBeenCalled();
  });

  it('shows other failures without reporting missing audio', async () => {
    const getRecordingUrl = vi.fn().mockRejectedValue(new Error('Please sign in.'));
    const { element, press, missing } = await renderWith({ getRecordingUrl });

    await press();

    expect(element.textContent).toContain('Please sign in.');
    expect(missing).not.toHaveBeenCalled();
  });
});
