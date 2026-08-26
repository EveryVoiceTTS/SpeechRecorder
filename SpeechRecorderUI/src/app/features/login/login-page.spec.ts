// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticationProvider } from '@speech-recorder/speech-recorder-api/auth';

import { AUTHENTICATION_PROVIDER } from '../../core/auth/authentication-provider.token';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;

  beforeEach(async () => {
    const authenticationProvider: AuthenticationProvider = {
      restoreSession: vi.fn(async () => null),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(async () => undefined),
      subscribe: vi.fn(() => () => undefined),
    };

    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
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
});
