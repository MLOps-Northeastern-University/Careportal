import { useSyncExternalStore } from 'react';
import { usePreference } from '@/lib/preferences';
import { themeChoice } from '@/lib/theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(DARK_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

/** The theme on screen: the one chosen in the portal, or else the operating system's. */
export function useColorScheme(): 'light' | 'dark' {
  const choice = usePreference(themeChoice);
  const system = useSyncExternalStore<'light' | 'dark'>(
    subscribe,
    () => (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'),
    () => 'light',
  );
  return choice === 'system' ? system : choice;
}
