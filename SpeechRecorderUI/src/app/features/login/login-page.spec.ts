// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import {
  AuthenticationError,
  type AuthenticationProvider,
} from '@speech-recorder/storage-adaptor/auth';

import { AUTHENTICATION_PROVIDER } from '../../core/auth/authentication-provider.token';
import { LoginPage } from './login-page';
import { ConfigService } from '../../core/services/config';
import { createTestCommunityConfig } from '../../../testing/community-config.fixture';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let signInWithPassword: ReturnType<typeof vi.fn<AuthenticationProvider['signInWithPassword']>>;

  beforeEach(async () => {
    signInWithPassword = vi.fn<AuthenticationProvider['signInWithPassword']>(async () => {
      throw new AuthenticationError('account-not-active', 'User is banned');
    });
    const authenticationProvider: AuthenticationProvider = {
      restoreSession: vi.fn(async () => null),
      signInWithPassword,
      signOut: vi.fn(async () => undefined),
      subscribe: vi.fn(() => () => undefined),
    };

    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
        { provide: ConfigService, useValue: { getConfig: createTestCommunityConfig } },
        { provide: AUTHENTICATION_PROVIDER, useValue: authenticationProvider },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('creates', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('shows who to contact with questions', () => {
    const link = fixture.nativeElement.querySelector('a[href^="mailto:"]') as HTMLAnchorElement;
    const { contactEmail } = createTestCommunityConfig().community;
    expect(link.getAttribute('href')).toBe(`mailto:${contactEmail}`);
    expect(link.textContent).toBe(contactEmail);
  });

  it('explains when an account is waiting for approval or disabled', async () => {
    fixture.componentInstance['form'].setValue({ username: 'mary', password: 'long-enough' });
    await fixture.componentInstance.signIn();
    fixture.detectChanges();

    expect(signInWithPassword).toHaveBeenCalledWith({ username: 'mary', password: 'long-enough' });
    expect(fixture.nativeElement.textContent).toContain('waiting for approval');
  });

  it('explains why someone was signed out', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
        { provide: ConfigService, useValue: { getConfig: createTestCommunityConfig } },
        {
          provide: AUTHENTICATION_PROVIDER,
          useValue: {
            restoreSession: vi.fn(async () => null),
            signInWithPassword: vi.fn(),
            signOut: vi.fn(async () => undefined),
            subscribe: vi.fn(() => () => undefined),
          } satisfies AuthenticationProvider,
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({ reason: 'account-not-active' }) },
          },
        },
      ],
    }).compileComponents();
    const page = TestBed.createComponent(LoginPage);
    await page.whenStable();

    expect(page.nativeElement.textContent).toContain('has been disabled');
  });
});
