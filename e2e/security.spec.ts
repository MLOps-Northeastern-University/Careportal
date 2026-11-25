import { expect, test } from '@playwright/test';
import { browserStorage, MARIA, signIn, signOut } from './helpers';

/* What a clinician or an attacker could do in a real browser, and what must never happen. */

const PATIENT_DETAILS = ['Maria', 'Alvarez', '555 0101', '5550101'];

test('signed out, every page goes to sign-in, and no patient data is requested', async ({
  page,
}) => {
  const staffCalls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/v1/')) staffCalls.push(request.url());
  });

  for (const path of [`/patients/${MARIA}`, '/inbox', '/admin/audit', '/account']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  }
  expect(staffCalls).toEqual([]);
});

test('signs back in to the page that asked, and never to another site', async ({ page }) => {
  await signIn(page, 'nurse', `/patients/${MARIA}/care-plan`);
  await expect(page).toHaveURL(`/patients/${MARIA}/care-plan`);
  await signOut(page);

  // History state another script set: the portal must not follow it off-site.
  await page.evaluate(() =>
    history.replaceState({ usr: { from: '//evil.example/steal' }, key: 'x', idx: 0 }, ''),
  );
  await page.reload();
  await page.getByLabel('Hospital email').fill('nurse@mednova-hospital.org');
  await page.getByLabel('Password').fill('mednova-demo');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL('/patients');
});

test('admins see no patient data, even by typing the address', async ({ page }) => {
  await signIn(page, 'admin');
  await expect(page).toHaveURL('/admin/staff');
  const staffCalls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/v1/staff')) staffCalls.push(request.url());
  });

  await page.goto(`/patients/${MARIA}`);

  await expect(page.getByText('Patient data is for clinicians')).toBeVisible();
  await expect(page.getByText('Maria Alvarez')).toHaveCount(0);
  expect(staffCalls).toEqual([]);
});

test('clinicians can’t open the admin area', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/admin/staff');
  await expect(page.getByText('This area is for admins')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('patient data stays out of storage and addresses; signing out forgets it', async ({
  page,
}) => {
  await signIn(page, 'doctor', `/patients/${MARIA}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Maria Alvarez' })).toBeVisible();
  await page.goto(`/patients/${MARIA}/messages`);
  await expect(page.getByRole('heading', { level: 1, name: 'Messages' })).toBeVisible();

  const stored = await browserStorage(page);
  for (const detail of [...PATIENT_DETAILS, MARIA]) expect(stored).not.toContain(detail);
  expect(page.url()).not.toMatch(/maria|alvarez/i);
  expect(await page.title()).not.toMatch(/maria|alvarez/i);

  await signOut(page);
  await page.goBack();

  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(page.getByText('Maria Alvarez')).toHaveCount(0);
});

test('a reload keeps the session; a new browser window starts signed out', async ({
  page,
  browser,
}) => {
  await signIn(page, 'nurse', `/patients/${MARIA}`);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Maria Alvarez' })).toBeVisible();

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(`/patients/${MARIA}`);
  await expect(otherPage.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await other.close();
});

test('a script in a patient message never runs', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (dialog) => {
    dialogs++;
    void dialog.dismiss();
  });
  await signIn(page, 'nurse', `/patients/${MARIA}/messages`);
  const attack = '<img src=x onerror="alert(1)"><script>alert(2)</script>';

  await page.getByRole('textbox', { name: 'Message to Maria Alvarez' }).fill(attack);
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText(attack)).toBeVisible();
  await expect(page.locator('main img[src="x"]')).toHaveCount(0);
  expect(dialogs).toBe(0);
});
