import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';

const CONFIG = readFileSync(join(__dirname, 'community-config.e2e.yaml'), 'utf8');

/**
 * Playwright's `test`, with every page served the browser-test community
 * config in place of the developer's own `community-config.yaml`.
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

/** Records a take longer than the config's 1 s minimum, using the buttons. */
export async function recordTake(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(page.getByLabel('Your recording')).toBeVisible();
}
