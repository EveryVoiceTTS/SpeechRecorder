import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type AuthenticationProvider } from '@speech-recorder/speech-recorder-api/auth';
import { vi } from 'vitest';

import { App } from './app';
import { AUTHENTICATION_PROVIDER } from './core/auth/authentication-provider.token';
import { provideTestConfigService } from '../testing/config-service.testing';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideTestConfigService(),
        {
          provide: AUTHENTICATION_PROVIDER,
          useValue: {
            restoreSession: vi.fn(async () => null),
            signInWithPassword: vi.fn(),
            signOut: vi.fn(async () => undefined),
            subscribe: vi.fn(() => () => undefined),
          } satisfies AuthenticationProvider,
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders a router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });
});
