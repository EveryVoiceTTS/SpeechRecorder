import { expect, recordTake, test } from './fixtures';

// The Record page from start to finish, with Chromium's fake microphone.
// Without sign-in, every role is granted and prompts come from the mock list.

test.beforeEach(async ({ page }) => {
  await page.goto('/record');
  await expect(page.getByRole('button', { name: 'Start recording' })).toBeVisible();
});

test('records, accepts, and submits a batch', async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    await recordTake(page);
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
  }

  await page.getByRole('button', { name: 'Submit recordings' }).click();

  await expect(page.getByRole('heading', { name: 'Thank you!' })).toBeVisible();
  await expect(page.getByText('We saved your 5 recordings.')).toBeVisible();
});

test('records and accepts with the keyboard', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.keyboard.press('Space');
  await expect(page.getByLabel('Your recording')).toBeVisible();

  await page.keyboard.press('Enter');

  // Accepting moves on to the next prompt, which has no take yet.
  await expect(page.getByRole('button', { name: 'Start recording' })).toBeVisible();
});

test('shows a picture of each take, and plays it', async ({ page }) => {
  await recordTake(page);

  await expect(page.locator('app-audio-view canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('keeps the controls in place from recording to listening back', async ({ page }) => {
  const actions = page.locator('.recording-controls__actions');
  const before = await actions.boundingBox();

  await recordTake(page);

  const after = await actions.boundingBox();
  expect(after?.y).toBe(before?.y);
});

test('refuses a take shorter than the minimum', async ({ page }) => {
  await page.getByRole('button', { name: 'Start recording' }).click();
  await page.getByRole('button', { name: 'Stop recording' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'That recording was too short. Please try again.',
  );
});

test('skips a prompt with a reason from the config', async ({ page }) => {
  const prompt = page.locator('app-prompt-display');
  const firstPrompt = await prompt.textContent();

  await page.getByRole('button', { name: 'Skip this prompt' }).click();
  await page.getByRole('radio', { name: "I don't know how to say it" }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Skip prompt' }).click();

  await expect(prompt).not.toHaveText(firstPrompt ?? '');
});

test('does not skip when the skip pop-up is cancelled', async ({ page }) => {
  const prompt = page.locator('app-prompt-display');
  const firstPrompt = await prompt.textContent();

  await page.getByRole('button', { name: 'Skip this prompt' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  // A skip would replace the prompt a moment later; give it time to show.
  await page.waitForTimeout(1000);
  await expect(prompt).toHaveText(firstPrompt ?? '');
});

test('mirrors the prompt and recording state to the booth display', async ({ page }) => {
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Booth display' }).click();
  const booth = await popup;

  const prompt = await page.locator('.prompt-display__text').textContent();
  await expect(booth.getByText(prompt ?? '', { exact: true })).toBeVisible();
  await expect(booth.getByText('Prompt 1 of 5')).toBeVisible();
  await expect(booth.getByRole('status')).toHaveText('Not recording');
  await expect(booth.getByRole('navigation')).toHaveCount(0);

  await page.bringToFront();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(booth.getByRole('status')).toHaveText('Recording');

  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(booth.getByRole('status')).toHaveText('Not recording');

  await page.keyboard.press('3');
  await expect(booth.getByText('Prompt 3 of 5')).toBeVisible();
});

test('warns before leaving with recordings that were not submitted', async ({ page }) => {
  await recordTake(page);

  await page.getByRole('link', { name: 'Review' }).click();
  const dialog = page.getByRole('dialog', { name: 'Leave without submitting?' });
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: 'Stay' }).click();
  await expect(page).toHaveURL(/\/record$/);
  await expect(page.getByLabel('Your recording')).toBeVisible();
});
