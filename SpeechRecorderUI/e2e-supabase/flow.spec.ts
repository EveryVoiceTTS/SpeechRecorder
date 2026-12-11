import { join } from 'node:path';

import { expect, signIn, test } from './fixtures';

// The whole path a recording takes, against a local Supabase and the storage
// broker: a coordinator uploads prompts, a speaker records them, a reviewer
// checks a clip, and a coordinator exports it. Each test signs in as a
// different person, and builds on the one before.
test.describe.configure({ mode: 'serial' });

test('a coordinator uploads prompts', async ({ page }) => {
  await signIn(page, 'coordinator');
  await page.goto('/prompts');
  await page.getByRole('tab', { name: 'Upload' }).click();

  await page.locator('input[type="file"]').setInputFiles(join(__dirname, 'prompts.psv'));
  await expect(page.getByText('Found 6 prompts.')).toBeVisible();

  await page.getByRole('combobox', { name: 'Language' }).click();
  await page.getByRole('option', { name: /Add a new language/ }).click();
  await page.getByLabel('Language code').fill('crk');
  await page.getByLabel('Language name').fill('Plains Cree');
  await page.getByLabel('Dataset name').fill('E2E animals');

  await page.getByRole('button', { name: 'Add 6 prompts' }).click();
  await expect(page.getByText('Added 6 prompts.')).toBeVisible();
});

test('a speaker records and submits a batch', async ({ page }) => {
  await signIn(page, 'speaker');
  await page.goto('/record');

  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Start recording' }).click();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Stop recording' }).click();
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Submit recordings' }).click();

  // The audio went through the storage broker to Supabase Storage.
  await expect(page.getByText('We saved your 5 recordings.')).toBeVisible({ timeout: 30_000 });
});

test("a reviewer sees a clip's waveform and marks it valid", async ({ page }) => {
  await signIn(page, 'reviewer');
  await page.goto('/review');

  const clips = page.locator('tr.mat-mdc-row:not(.review-page__details-row)');
  await expect(clips).toHaveCount(5);

  // The waveform, in the Details row, reads the audio back from storage, through a broker link.
  await page.getByRole('button', { name: 'Details' }).first().click();
  await expect(page.locator('app-audio-view canvas').first()).toBeVisible({ timeout: 30_000 });

  // A reviewed clip leaves the "Not reviewed yet" list.
  await clips.first().getByRole('button', { name: 'Valid', exact: true }).click();
  await expect(page.getByText('Marked valid')).toBeVisible();
  await expect(clips).toHaveCount(4);
});

test('a coordinator exports the valid clip', async ({ page }) => {
  await signIn(page, 'coordinator');
  await page.goto('/export');

  await page.getByRole('button', { name: 'Create export' }).click();

  await expect(page.getByText('Exported 1 clip.')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('app-export-history').getByRole('listitem').first()).toBeVisible();
});
