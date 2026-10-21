import { delay } from 'msw';
import { HttpResponse } from 'msw/http';
import { config } from '@/config';

/** The full URL of a Backend path, so fake handlers match exactly what the real client calls. */
export function apiUrl(path: `/${string}`): string {
  return `${config.apiBaseUrl}${path}`;
}

/** An error in FastAPI's format (`{ "detail": "..." }`), so the app handles it exactly like a real one. */
export function apiError(status: number, detail: string) {
  return HttpResponse.json({ detail }, { status });
}

/** A short, realistic wait in the browser, so loading states are visible. None in tests. */
export function fakeLatency() {
  return delay(import.meta.env.MODE === 'test' ? 0 : 'real');
}
