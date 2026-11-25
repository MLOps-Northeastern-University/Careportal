import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { createElement } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { setAccessTokenSource } from '@/api/accessToken';
import { resetPreferences } from '@/lib/preferences';
import { fakeIdToken } from '@/mocks/fakeAccounts';
import { resetFakeData } from '@/mocks/handlers';
import { server } from '@/mocks/server';

// Pages load their code on first use. The first test to open one waits for that, which
// takes longer than the default 1 second when the whole suite runs in parallel, and
// several seconds with coverage on. A wait ends as soon as the element appears, so this
// only gives a slow first load room; it doesn't slow passing tests.
configure({ asyncUtilTimeout: 8000 });

// Every request in tests goes to the fake API. A request with no handler fails
// the test, so a missing mock can never silently reach a real server.
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:start', ({ requestId }) => inFlight.add(requestId));
  server.events.on('request:end', ({ requestId }) => inFlight.delete(requestId));
});

/** Requests the fake API is still answering. Tests remove only their own listeners. */
const inFlight = new Set<string>();
const SETTLE_LIMIT_MS = 2000;

/**
 * Wait for requests still being answered, such as the ones cancelled when a test signs
 * out, so none is left over when the next test starts.
 */
async function requestsSettled() {
  const start = Date.now();
  while (inFlight.size > 0 && Date.now() - start < SETTLE_LIMIT_MS) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  inFlight.clear();
}

// API calls made outside a rendered app (the api/ tests) go as the demo nurse.
// renderRoute() signs in its own account.
beforeEach(() => {
  setAccessTokenSource(() => Promise.resolve(fakeIdToken('fake-staff-nurse')));
});

afterEach(async () => {
  // Unmount first, which cancels the app's requests, then let those finish before the
  // fake API is reset.
  cleanup();
  await requestsSettled();
  server.resetHandlers();
  // Each test starts with the same fake patients, whatever the last one changed.
  resetFakeData();
  // And with no theme or panel choices left from the last.
  resetPreferences();
  delete document.documentElement.dataset.theme;
});

afterAll(() => {
  server.close();
});

// The UI components read these browser APIs, which jsdom doesn't provide.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList,
});

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

// jsdom has no layout, so a real chart would draw nothing measurable. Tests check the
// chart's summary (its label) and its table view instead; EChart.test.tsx tests the wrapper.
vi.mock('@/components/charts/EChart', () => ({
  default: ({ label }: { label: string }) =>
    createElement('div', { role: 'img', 'aria-label': label }),
}));
