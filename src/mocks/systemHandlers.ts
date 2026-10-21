import { http, HttpResponse } from 'msw/http';
import { apiUrl } from './http';

/** GET /healthz, as in the Backend's app/main.py. */
export const systemHandlers = [
  http.get(apiUrl('/healthz'), () => HttpResponse.json({ status: 'ok' })),
];
