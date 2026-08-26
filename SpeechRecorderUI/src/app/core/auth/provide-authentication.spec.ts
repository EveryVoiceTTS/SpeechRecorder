// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { TestBed } from '@angular/core/testing';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseAuthenticationProvider } from '@speech-recorder/speech-recorder-api/auth';
import { describe, expect, it, vi } from 'vitest';

import type { AuthConfig } from '../models/config';
import { ConfigService } from '../services/config';
import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';
import { AUTHENTICATION_PROVIDER } from './authentication-provider.token';
import { provideAuthentication } from './provide-authentication';

function configureTestBed(authConfig: AuthConfig, supabaseClient?: SupabaseClient): void {
  TestBed.configureTestingModule({
    providers: [
      provideAuthentication(),
      {
        provide: ConfigService,
        useValue: { getAuthConfig: vi.fn(() => authConfig) },
      },
      ...(supabaseClient ? [{ provide: SUPABASE_CLIENT, useValue: supabaseClient }] : []),
    ],
  });
}

describe('provideAuthentication', () => {
  it('provides one Supabase authentication adapter for a Supabase configuration', () => {
    configureTestBed(
      {
        type: 'supabase',
        url: 'https://test-project.supabase.co',
        publishableKey: 'sb_publishable_test_key',
      },
      {} as SupabaseClient,
    );

    const firstProvider = TestBed.inject(AUTHENTICATION_PROVIDER);
    const secondProvider = TestBed.inject(AUTHENTICATION_PROVIDER);

    expect(firstProvider).toBeInstanceOf(SupabaseAuthenticationProvider);
    expect(firstProvider).toBe(secondProvider);
  });

  it('does not require a Supabase client for an unsupported configuration', () => {
    configureTestBed({ type: 'none' });

    expect(() => TestBed.inject(AUTHENTICATION_PROVIDER)).toThrow(
      /Authentication not implemented: none/,
    );
  });
});
