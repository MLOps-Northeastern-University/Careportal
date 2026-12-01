import { expect, test } from '@playwright/test';
import { expectAccessible, HELEN, MARIA, signIn, type Role } from './helpers';

/* Every main page, checked by axe against WCAG 2.1 AA, in light and dark. */

const PAGES: { role: Role; path: string }[] = [
  { role: 'nurse', path: '/patients' },
  { role: 'nurse', path: `/patients/${MARIA}` },
  { role: 'nurse', path: `/patients/${MARIA}/care-plan` },
  { role: 'nurse', path: `/patients/${MARIA}/messages` },
  { role: 'nurse', path: '/patients/new' },
  { role: 'nurse', path: '/inbox' },
  { role: 'nurse', path: '/account' },
  { role: 'admin', path: '/admin/staff' },
  { role: 'admin', path: '/admin/audit' },
  { role: 'admin', path: '/admin/monitoring' },
  { role: 'admin', path: '/admin/monitoring?tab=model' },
  { role: 'admin', path: '/admin/monitoring?tab=drift' },
  { role: 'admin', path: '/admin/monitoring?tab=data' },
  { role: 'admin', path: '/admin/monitoring?tab=alerts' },
  { role: 'admin', path: '/admin/monitoring?tab=releases' },
  { role: 'admin', path: '/admin/monitoring?tab=phone' },
  { role: 'admin', path: '/admin/settings' },
];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test('sign-in and password reset', async ({ page }) => {
      await page.goto('/sign-in');
      await expectAccessible(page);
      await page.goto('/sign-in/reset');
      await expectAccessible(page);
    });

    for (const { role, path } of PAGES) {
      test(`${path} (${role})`, async ({ page }) => {
        await signIn(page, role, path);
        await expectAccessible(page);
      });
    }

    test('a visit in progress', async ({ page }) => {
      await signIn(page, 'doctor', `/patients/${HELEN}`);
      await page.getByRole('link', { name: 'Continue visit' }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Visit' })).toBeVisible();
      await expectAccessible(page);
    });
  });
}
