import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';
import type { AuthenticationProvider, UserRole } from '@speech-recorder/storage-adaptor/auth';
import { vi } from 'vitest';

import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';
import { AUTHENTICATION_PROVIDER } from '../../../core/auth/authentication-provider.token';
import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { RecordPage } from './record-page';

describe('RecordPage', () => {
  let component: RecordPage;
  let fixture: ComponentFixture<RecordPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecordPage],
      providers: [
        { provide: STORAGE_ADAPTOR, useValue: new MemoryStorageAdaptor() },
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
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads a batch of sentences on init', () => {
    expect(component['batch']().length).toBeGreaterThan(0);
  });

  it('shows the first sentence once loaded', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-sentence-prompt')).toBeTruthy();
  });
});
