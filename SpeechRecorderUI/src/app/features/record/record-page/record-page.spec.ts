import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';
import type { AuthenticationProvider, UserRole } from '@speech-recorder/storage-adaptor/auth';
import { vi } from 'vitest';

import { provideTestConfigService } from '../../../../testing/config-service.testing';
import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';
import { AUTHENTICATION_PROVIDER } from '../../../core/auth/authentication-provider.token';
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

  beforeEach(async () => {
    // jsdom doesn't implement object URLs.
    URL.revokeObjectURL = vi.fn();
    storage = new MemoryStorageAdaptor();

    await TestBed.configureTestingModule({
      imports: [RecordPage],
      providers: [
        provideTestConfigService(),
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

  it('skips the current prompt with S, keeping the batch full', async () => {
    const skippedId = component['currentSlot']()?.prompt.id;

    pressKey('s');
    await settle();

    expect(component['slots']().length).toBe(5);
    expect(component['slots']().map((slot) => slot.prompt.id)).not.toContain(skippedId);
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

  it('does not submit until every recording is accepted', async () => {
    recordAll(false);
    component['slots'].update((slots) => slots.map((s, i) => (i === 0 ? s : { ...s, take: null })));

    await component['submitBatch']();

    expect(storage.recordings.size).toBe(0);
  });
});
