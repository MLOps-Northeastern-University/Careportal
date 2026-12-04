/**
 * Deleting a patient for good: the admin types the patient's full name to confirm.
 * The Backend compares it the same way, ignoring case and spaces at either end.
 */
export function namesMatch(typed: string, fullName: string): boolean {
  const normal = (name: string) => name.trim().toLowerCase();
  return typed.trim() !== '' && normal(typed) === normal(fullName);
}
