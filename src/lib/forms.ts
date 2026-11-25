import { flushSync } from 'react-dom';

/**
 * Show a form's errors, then move to the first field with one, so keyboard and
 * screen reader users land on the problem. Fields mark errors with aria-invalid.
 */
export function showErrorsAndFocus(form: HTMLFormElement, showErrors: () => void): void {
  // Render the errors now, so the field to focus is already marked.
  flushSync(showErrors);
  form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Looks like an email address. The real check is whether mail arrives. */
export function looksLikeEmail(text: string): boolean {
  return EMAIL_SHAPE.test(text.trim());
}
