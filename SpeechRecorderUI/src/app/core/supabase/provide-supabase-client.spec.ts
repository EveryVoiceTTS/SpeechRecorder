// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import type { AuthConfig } from '../models/config';
import { ConfigService } from '../services/config';
import { provideSupabaseClient } from './provide-supabase-client';
import { SUPABASE_CLIENT } from './supabase-client.token';

function configureTestBed(authConfig: AuthConfig): void {
  TestBed.configureTestingModule({
    providers: [
      provideSupabaseClient(),
      {
        provide: ConfigService,
        useValue: { getAuthConfig: () => authConfig },
      },
    ],
  });
}

describe('provideSupabaseClient', () => {
  it('creates one shared client for a Supabase configuration', () => {
    configureTestBed({
      type: 'supabase',
      url: 'https://test-project.supabase.co',
      publishableKey: 'sb_publishable_test_key',
    });

    const firstClient = TestBed.inject(SUPABASE_CLIENT);
    const secondClient = TestBed.inject(SUPABASE_CLIENT);

    expect(firstClient).toBe(secondClient);
    expect(firstClient.auth).toBeDefined();
  });

  it('allows a non-Supabase configuration until the client is requested', () => {
    configureTestBed({ type: 'none' });

    expect(() => TestBed.inject(SUPABASE_CLIENT)).toThrow(/does not configure Supabase/);
  });
});
