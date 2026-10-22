import { useSyncExternalStore } from 'react';

// Rewritten from shadcn's generated hook, which set state inside an effect and so
// rendered twice. Reading the media query directly gives the right value on the first render.
const MOBILE_QUERY = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

/** Whether the screen is phone-sized (narrower than 768 px). */
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}
