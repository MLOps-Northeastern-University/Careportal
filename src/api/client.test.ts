import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { setAccessTokenSource } from './accessToken';
import { backend, proposedBackend, unwrap } from './client';
import { ApiError, NetworkError, NotAvailableError } from './errors';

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

describe('the sign-in token', () => {
  /** The headers and address of the next call to /healthz. */
  function captureNextCall() {
    const seen: { authorization: string | null; url: string }[] = [];
    server.use(
      http.get(apiUrl('/healthz'), ({ request }) => {
        seen.push({ authorization: request.headers.get('Authorization'), url: request.url });
        return HttpResponse.json({ status: 'ok' });
      }),
    );
    return seen;
  }

  it('goes with every call, read fresh each time so a refreshed token is used', async () => {
    const seen = captureNextCall();
    let token = 'token-1';
    setAccessTokenSource(() => Promise.resolve(token));

    await healthz();
    token = 'token-2';
    await healthz();

    expect(seen.map((s) => s.authorization)).toEqual(['Bearer token-1', 'Bearer token-2']);
  });

  it('only in the Authorization header, never in the address', async () => {
    const seen = captureNextCall();
    setAccessTokenSource(() => Promise.resolve('secret-token'));

    await healthz();

    expect(seen[0]?.url).not.toContain('secret-token');
  });

  it("isn't sent once signed out", async () => {
    const seen = captureNextCall();
    setAccessTokenSource(() => Promise.resolve(null));

    await healthz();

    expect(seen[0]?.authorization).toBeNull();
  });
});

describe("proposed endpoints the Backend hasn't built", () => {
  const visits = () =>
    unwrap(
      proposedBackend.GET('/v1/staff/patients/{patient_id}/visits', {
        params: { path: { patient_id: 'p-1' } },
      }),
    );
  const visitsPath = apiUrl('/v1/staff/patients/p-1/visits');

  it("are 'not available yet' when FastAPI has no such route (404 Not Found)", async () => {
    server.use(http.get(visitsPath, () => apiError(404, 'Not Found')));

    const error = await visits().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotAvailableError);
    expect(error).toMatchObject({
      status: 404,
      message: "This part of MedNova isn't available yet.",
    });
  });

  it("are 'not available yet' when the path exists for other methods only (405)", async () => {
    server.use(http.get(visitsPath, () => apiError(405, 'Method Not Allowed')));
    await expect(visits()).rejects.toBeInstanceOf(NotAvailableError);
  });

  it("keep the Backend's own 404 once built, so a missing record is still an error", async () => {
    server.use(http.get(visitsPath, () => apiError(404, 'No patient with this ID.')));

    const error = await visits().catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(NotAvailableError);
    expect(error).toMatchObject({ status: 404, message: 'No patient with this ID.' });
  });

  it('keep a 404 with no readable body as an ordinary error', async () => {
    server.use(http.get(visitsPath, () => new HttpResponse('nope', { status: 404 })));
    await expect(visits()).rejects.not.toBeInstanceOf(NotAvailableError);
  });

  it('never apply to endpoints the Backend has: their 404 stays an error', async () => {
    server.use(http.get(apiUrl('/healthz'), () => apiError(404, 'Not Found')));

    const error = await healthz().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).not.toBeInstanceOf(NotAvailableError);
  });
});
