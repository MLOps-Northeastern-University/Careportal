import { expect, test } from '@playwright/test';
import { MARIA, signIn } from './helpers';

/* The main journeys, end to end, on a desktop and on a phone. */

test('a nurse finds a patient and reads their overview', async ({ page }) => {
  await signIn(page, 'nurse');
  await expect(page).toHaveURL('/patients');

  await page.getByRole('searchbox', { name: 'Search patients by name' }).fill('maria');
  await page.getByRole('link', { name: /Maria Alvarez/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Maria Alvarez' })).toBeVisible();
  await expect(page).toHaveURL(`/patients/${MARIA}`);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
});

test('a doctor starts a visit, then discards it', async ({ page }) => {
  await signIn(page, 'doctor', `/patients/${MARIA}`);

  await page.getByRole('button', { name: 'Start visit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Visit' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/patients/${MARIA}/visits/[0-9a-f-]{36}$`));

  await page.getByRole('button', { name: 'Discard visit' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard visit' }).click();

  await expect(page).toHaveURL(`/patients/${MARIA}`);
  await expect(page.getByRole('button', { name: 'Start visit' })).toBeVisible();
});

test('a nurse replies to a patient', async ({ page }) => {
  await signIn(page, 'nurse', `/patients/${MARIA}/messages`);
  const box = page.getByRole('textbox', { name: 'Message to Maria Alvarez' });

  await box.fill('We will call you tomorrow morning.');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('We will call you tomorrow morning.')).toBeVisible();
  await expect(box).toHaveValue('');
});

test('no page scrolls sideways', async ({ page }) => {
  await signIn(page, 'doctor');
  for (const path of ['/patients', `/patients/${MARIA}`, `/patients/${MARIA}/messages`, '/inbox']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
