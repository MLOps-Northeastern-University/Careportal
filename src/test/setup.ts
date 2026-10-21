import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { resetFakeData } from '@/mocks/handlers';
import { server } from '@/mocks/server';

// Every request in tests goes to the fake API. A request with no handler fails
// the test, so a missing mock can never silently reach a real server.
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  // Each test starts with the same fake patients, whatever the last one changed.
  resetFakeData();
  cleanup();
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
