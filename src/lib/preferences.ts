import { useSyncExternalStore } from 'react';

/**
 * A per-browser convenience, such as the theme or a collapsed panel, kept in
 * localStorage. Never patient data. Storage can be blocked or cleared (private
 * windows, strict settings), so every read and write may fail and fall back.
 */
export interface Preference<T> {
  get: () => T;
  set: (value: T) => void;
  subscribe: (onChange: () => void) => () => void;
}

const everyPreference = new Set<() => void>();

/** Back to every default, for tests: each starts as a first visit would. */
export function resetPreferences(): void {
  everyPreference.forEach((reset) => reset());
}

export function createPreference<T extends string>(
  key: string,
  fallback: T,
  isValid: (value: string) => value is T,
): Preference<T> {
  const listeners = new Set<() => void>();
  let current = read();

  function read(): T {
    try {
      const stored = window.localStorage.getItem(key);
      return stored !== null && isValid(stored) ? stored : fallback;
    } catch {
      return fallback;
    }
  }

  const preference: Preference<T> = {
    get: () => current,
    set(value) {
      current = value;
      try {
        if (value === fallback) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
      } catch {
        // Kept for this visit only.
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
  everyPreference.add(() => preference.set(fallback));
  return preference;
}

/** A preference's value, re-rendering when it changes anywhere in the app. */
export function usePreference<T extends string>(preference: Preference<T>): T {
  return useSyncExternalStore(preference.subscribe, preference.get, preference.get);
}
