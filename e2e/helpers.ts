import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
export const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';

export type Role = 'nurse' | 'doctor' | 'admin';

/** Sign in with a demo account, from the sign-in page, and wait to land. */
export async function signIn(page: Page, role: Role, path = '/') {
  await page.goto(path);
  await page.getByLabel('Hospital email').fill(`${role}@mednova-hospital.org`);
  await page.getByLabel('Password').fill('mednova-demo');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'));
  await expect(page.locator('#main')).toBeVisible();
}

/** Sign out from the sidebar, opening it first on a phone. */
export async function signOut(page: Page) {
  const button = page.getByRole('button', { name: 'Sign out' });
  if (!(await button.isVisible()))
    await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await button.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
}

/** WCAG 2.1 A and AA, as checked by axe. Every violation fails, listed by rule and element. */
export async function expectAccessible(page: Page) {
  // Let the page finish loading and animating in, with the pointer off any hover effect.
  await page.mouse.move(0, 0);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.getByText(/^Loading/)).toHaveCount(0);
  // Every request answered: a part still waiting for its data can be mid-change, like a
  // button fading back in as it's enabled, which axe would judge halfway.
  await page.waitForLoadState('networkidle');
  // Two frames, so an entrance animation that starts with the page has started.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  // Entrance animations change colours while they run; the endless background ones don't count.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  // Any transition still running (a hover, a fade as a button is enabled) jumps to its
  // end, so axe only ever sees finished states, however slow the machine.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n` +
      v.nodes
        .map((n) => `    ${n.target.join(' ')}\n      ${n.failureSummary?.replace(/\s+/g, ' ')}`)
        .join('\n'),
  );
  expect(found, found.join('\n')).toEqual([]);
}

/** Everything the page has kept in the browser: storage, cookies and IndexedDB names. */
export async function browserStorage(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const dump = (storage: Storage) =>
      Object.keys(storage)
        .map((key) => `${key}=${storage.getItem(key)}`)
        .join('\n');
    const databases = (await indexedDB.databases?.()) ?? [];
    return [
      dump(localStorage),
      dump(sessionStorage),
      document.cookie,
      databases.map((d) => d.name).join(','),
    ].join('\n');
  });
}
