import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';
import type { AuthenticationProvider, UserRole } from '@speech-recorder/storage-adaptor/auth';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { provideTestConfigService } from '../../../../testing/config-service.testing';
import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';
import { AUTHENTICATION_PROVIDER } from '../../../core/auth/authentication-provider.token';
import { AudioRecorderService, type MicrophoneInfo } from '../../../core/services/audio-recorder';
import { DeviceCopyService } from '../../../core/storage/device-copy';
import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { RecordPage } from './record-page';

/** Lets pending promise callbacks (e.g. a skip's follow-up fetch) run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

function pressKey(key: string): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key }));
}

// These tests run without Supabase, so prompts come from the mock data.
describe('RecordPage', () => {
  let component: RecordPage;
  let fixture: ComponentFixture<RecordPage>;
  let storage: MemoryStorageAdaptor;
  /** Stands in for the microphone, which tests can't use. */
  let recorder: {
    state: ReturnType<typeof signal<'idle' | 'recording' | 'stopped'>>;
    level: ReturnType<typeof signal<number>>;
    microphone: ReturnType<typeof signal<MicrophoneInfo | null>>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    // jsdom doesn't implement object URLs.
    URL.revokeObjectURL = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:take');
    storage = new MemoryStorageAdaptor();
    const state = signal<'idle' | 'recording' | 'stopped'>('idle');
    recorder = {
      state,
      level: signal(0),
      microphone: signal<MicrophoneInfo | null>(null),
      start: vi.fn(async () => state.set('recording')),
      stop: vi.fn(async () => {
        state.set('stopped');
        return { blob: new Blob(), durationMs: 10000, sampleRate: 48000 };
      }),
      reset: vi.fn(() => state.set('idle')),
    };

    await TestBed.configureTestingModule({
      imports: [RecordPage],
      providers: [
        provideTestConfigService(),
        { provide: AudioRecorderService, useValue: recorder },
        { provide: STORAGE_ADAPTOR, useValue: storage },
        {
          provide: AUTHENTICATION_PROVIDER,
          useValue: {
            restoreSession: vi.fn(async () => ({
              user: {
                id: 'speaker-1',
                username: 'speaker@example.com',
                displayName: 'Speaker',
                roles: ['speaker'] as readonly UserRole[],
              },
              accessToken: 'test-token',
              expiresAt: null,
            })),
            signInWithPassword: vi.fn(),
            signOut: vi.fn(async () => undefined),
            subscribe: vi.fn(() => () => undefined),
          } satisfies AuthenticationProvider,
        },
      ],
    }).compileComponents();

    await TestBed.inject(AuthenticationStateService).initialize();
    fixture = TestBed.createComponent(RecordPage);
    component = fixture.componentInstance;
    await settle();
    await fixture.whenStable();
  });

  /** Gives every prompt in the batch a recording, accepted or not. */
  function recordAll(accepted: boolean): void {
    component['slots'].update((slots) =>
      slots.map((slot, i) => ({
        ...slot,
        take: {
          clipId: `clip-${i}`,
          audio: new Blob(),
          durationMs: 1500,
          sampleRate: 48000,
          recordedAt: new Date(),
          url: `blob:take-${i}`,
          accepted,
        },
      })),
    );
  }

  it('loads a batch of five prompts', () => {
    expect(component['slots']().length).toBe(5);
    expect((fixture.nativeElement as HTMLElement).querySelector('app-prompt-display')).toBeTruthy();
  });

  it('goes to a prompt with the number keys', () => {
    pressKey('3');
    expect(component['currentIndex']()).toBe(2);
  });

  it('asks for a reason with S, then skips, keeping the batch full', async () => {
    const skippedId = component['currentSlot']()?.prompt.id;
    const open = vi
      .spyOn(component['dialog'], 'open')
      .mockReturnValue({ afterClosed: () => of('Hard to say') } as never);

    pressKey('s');
    await settle();

    expect(open).toHaveBeenCalled();

    expect(component['slots']().length).toBe(5);
    expect(component['slots']().map((slot) => slot.prompt.id)).not.toContain(skippedId);
  });

  it('does not skip when the speaker cancels', async () => {
    const promptIds = component['slots']().map((slot) => slot.prompt.id);
    vi.spyOn(component['dialog'], 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as never);

    pressKey('s');
    await settle();

    expect(component['slots']().map((slot) => slot.prompt.id)).toEqual(promptIds);
  });

  it('ignores shortcuts while a pop-up is open', () => {
    vi.spyOn(component['dialog'], 'openDialogs', 'get').mockReturnValue([{}] as never);

    pressKey('3');

    expect(component['currentIndex']()).toBe(0);
  });

  it('accepts the current recording with Enter and moves to the next prompt', () => {
    recordAll(false);

    pressKey('Enter');

    expect(component['slots']()[0].take?.accepted).toBe(true);
    expect(component['currentIndex']()).toBe(1);
  });

  it('submits the batch with Enter once every recording is accepted', async () => {
    recordAll(true);

    pressKey('Enter');
    await settle();

    expect(storage.recordings.size).toBe(5);
    expect(component['status']()).toBe('complete');
  });

  it('tells the speaker when their microphone is below the community rate', () => {
    recorder.microphone.set({
      savedSampleRate: 44100,
      configuredSampleRate: 48000,
    } as MicrophoneInfo);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Your microphone records at 44,100 Hz');
  });

  it('says so when the upload worked but the copy on this computer failed', async () => {
    const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    TestBed.inject(DeviceCopyService).reportResult(new Error('folder removed'));
    recordAll(true);

    await component['submitBatch']();

    expect(component['status']()).toBe('complete');
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining("the copy on this computer wasn't saved (folder removed)"),
      'Dismiss',
    );
  });

  it('does not submit until every recording is accepted', async () => {
    recordAll(false);
    component['slots'].update((slots) => slots.map((s, i) => (i === 0 ? s : { ...s, take: null })));

    await component['submitBatch']();

    expect(storage.recordings.size).toBe(0);
  });

  describe('leaving with unsubmitted recordings', () => {
    /** Answers the leave dialog with `leave`, and returns the spy on opening it. */
    function answerDialog(leave: boolean) {
      return vi
        .spyOn(component['dialog'], 'open')
        .mockReturnValue({ afterClosed: () => of(leave) } as never);
    }

    it('lets the speaker leave without asking when nothing was recorded', async () => {
      const open = answerDialog(false);
      expect(await component.confirmLeave()).toBe(true);
      expect(open).not.toHaveBeenCalled();
    });

    it('asks first, and stays unless the speaker chooses to leave', async () => {
      recordAll(false);
      const open = answerDialog(false);

      expect(await component.confirmLeave()).toBe(false);
      expect(open.mock.calls[0][1]).toEqual({ data: { count: 5 } });

      answerDialog(true);
      expect(await component.confirmLeave()).toBe(true);
    });

    it('does not ask once the batch is submitted', async () => {
      recordAll(true);
      await component['submitBatch']();
      const open = answerDialog(false);

      expect(await component.confirmLeave()).toBe(true);
      expect(open).not.toHaveBeenCalled();
    });

    it('asks the browser to confirm closing the tab', () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);

      recordAll(false);
      const again = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(again);
      expect(again.defaultPrevented).toBe(true);
    });
  });

  it('records at the configured sampling rate and stops at the maximum length', async () => {
    vi.useFakeTimers();
    try {
      await component['toggleRecording']();
      // The test config has sampling_rate 48000 and max_clip_duration_ms 10000.
      expect(recorder.start).toHaveBeenCalledWith(48000);

      vi.advanceTimersByTime(9999);
      expect(recorder.stop).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      await vi.waitFor(() => expect(recorder.stop).toHaveBeenCalledOnce());
    } finally {
      vi.useRealTimers();
    }
  });
});
