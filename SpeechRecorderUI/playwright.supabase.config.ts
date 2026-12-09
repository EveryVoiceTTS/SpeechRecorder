import { defineConfig } from '@playwright/test';

import base from './playwright.config';

/**
 * Browser tests against a local Supabase (`npm run e2e:supabase`), run by the
 * "Supabase tests" GitHub Actions workflow: Docker can't be used on the
 * team's Macs. Needs SUPABASE_URL, SUPABASE_ANON_KEY and
 * SUPABASE_SERVICE_ROLE_KEY, from `supabase status`. global-setup.ts creates
 * the test accounts and the storage bucket.
 */
export default defineConfig({
  ...base,
  testDir: 'e2e-supabase',
  // One flow, in order: upload, record, review, export.
  fullyParallel: false,
  workers: 1,
  globalSetup: './e2e-supabase/global-setup.ts',
});
