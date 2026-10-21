import { createPreference } from './preferences';

/** Follow the operating system, or always light or dark. */
export type ThemeChoice = 'system' | 'light' | 'dark';

const CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export const themeChoice = createPreference<ThemeChoice>(
  'mednova.theme',
  'system',
  (value): value is ThemeChoice => (CHOICES as readonly string[]).includes(value),
);

/**
 * Mark the page with the chosen theme, for index.css: `data-theme="light"` or
 * `"dark"`, or nothing to follow the system. Runs before the first render and on
 * every change, from a module rather than an inline script the security policy
 * would have to allow.
 */
export function applyTheme(choice: ThemeChoice = themeChoice.get()): void {
  const root = document.documentElement;
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
}

export function chooseTheme(choice: ThemeChoice): void {
  themeChoice.set(choice);
  applyTheme(choice);
}
