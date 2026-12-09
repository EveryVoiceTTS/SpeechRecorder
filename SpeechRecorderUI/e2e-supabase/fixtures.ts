import { test as base, expect, type Page } from '@playwright/test';

import { ACCOUNTS, type Account, env, PASSWORD } from './accounts';

/** The community config for these tests: Supabase sign-in, on the local Supabase. */
const CONFIG = `
community:
  name: 'E2E Community'
  language_code: crk
  contact_email: e2e@example.com
recording:
  min_clip_duration_ms: 1000
  max_clip_duration_ms: 15000
  sampling_rate: 48000
authentication:
  type: supabase
  url: ${env('SUPABASE_URL')}
  publishable_key: ${env('SUPABASE_ANON_KEY')}
`;

/**
 * Playwright's `test`, with every page served the config above in place of
 * the developer's own `community-config.yaml`.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/config/community-config.yaml', (route) =>
      route.fulfill({ body: CONFIG, contentType: 'text/yaml' }),
    );
    await use(page);
  },
});

export { expect };

/** Signs in on the login page as one of the test accounts. */
export async function signIn(page: Page, account: Account): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Username').fill(ACCOUNTS[account].email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
