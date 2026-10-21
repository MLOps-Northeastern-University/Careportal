import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { backend, unwrap } from './client';
import { ApiError, NetworkError } from './errors';

const healthz = () => unwrap(backend.GET('/healthz'));

describe('unwrap', () => {
  it('returns the data of a successful call', async () => {
    await expect(healthz()).resolves.toEqual({ status: 'ok' });
  });

  it("turns an error response into an ApiError with the Backend's message", async () => {
    server.use(http.get(apiUrl('/healthz'), () => apiError(404, 'No patient with this ID.')));

    const error = await healthz().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: 'No patient with this ID.' });
  });

  it('uses the first message of a validation error', async () => {
    server.use(
      http.get(apiUrl('/healthz'), () =>
        HttpResponse.json(
          { detail: [{ loc: ['query', 'limit'], msg: 'Input should be less than 100' }] },
          { status: 422 },
        ),
      ),
    );

    await expect(healthz()).rejects.toMatchObject({
      status: 422,
      message: 'Input should be less than 100',
    });
  });

  it('falls back to a generic message when the error has no readable body', async () => {
    server.use(
      http.get(apiUrl('/healthz'), () => new HttpResponse('Bad gateway', { status: 502 })),
    );

    await expect(healthz()).rejects.toMatchObject({ status: 502 });
  });

  it('turns a failure to reach the Backend into a NetworkError, so it can be retried', async () => {
    server.use(http.get(apiUrl('/healthz'), () => HttpResponse.error()));

    const error = await healthz().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(error).not.toBeInstanceOf(ApiError);
  });
});
