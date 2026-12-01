import { http, HttpResponse } from 'msw/http';
import { apiUrl } from './http';

/**
 * GET /health and /healthz, as in the Backend's app/main.py. The sign-in page asks
 * /health: on Cloud Run, Google's front end answers /healthz itself.
 */
export const systemHandlers = [
  http.get(apiUrl('/health'), () => HttpResponse.json({ status: 'ok' })),
  http.get(apiUrl('/healthz'), () => HttpResponse.json({ status: 'ok' })),
];
