import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/errors';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { fakePatientsDb } from '../mocks/fakeDb';
import { listPatients, MAX_PAGE_SIZE } from './patientsApi';

const patientFixtures = fakePatientsDb.all();

describe('listPatients', () => {
  it('returns every patient, newest first, mapped to the portal types', async () => {
    const page = await listPatients();

    expect(page.total).toBe(patientFixtures.length);
    expect(page.patients).toHaveLength(patientFixtures.length);
    expect(page.patients[0]).toMatchObject({ fullName: 'George Mensah', status: 'pending' });
    expect(page.patients.at(-1)).toMatchObject({ fullName: 'Walter Kim', status: 'ended' });
  });

  it('sends the query the Backend expects', async () => {
    let sent: URLSearchParams | undefined;
    server.use(
      http.get(apiUrl('/v1/staff/patients'), ({ request }) => {
        sent = new URL(request.url).searchParams;
        return HttpResponse.json({ total: 0, patients: [] });
      }),
    );

    await listPatients({ status: 'active', search: '  maria ', offset: 20 });

    expect(Object.fromEntries(sent ?? [])).toEqual({
      status: 'active',
      search: 'maria',
      limit: String(MAX_PAGE_SIZE),
      offset: '20',
    });
  });

  it('leaves out an empty search', async () => {
    let sent: URLSearchParams | undefined;
    server.use(
      http.get(apiUrl('/v1/staff/patients'), ({ request }) => {
        sent = new URL(request.url).searchParams;
        return HttpResponse.json({ total: 0, patients: [] });
      }),
    );

    await listPatients({ search: '   ' });

    expect(sent?.has('search')).toBe(false);
  });

  it('searches names without caring about case, like the Backend', async () => {
    const page = await listPatients({ search: 'ALVAREZ' });
    expect(page.patients.map((p) => p.fullName)).toEqual(['Maria Alvarez']);
  });

  it('filters by status', async () => {
    const page = await listPatients({ status: 'pending' });
    expect(page.patients.every((p) => p.status === 'pending')).toBe(true);
    expect(page.total).toBe(2);
  });

  it('reports the total across pages', async () => {
    const page = await listPatients({ limit: 3, offset: 0 });
    expect(page.patients).toHaveLength(3);
    expect(page.total).toBe(patientFixtures.length);
  });

  it("turns the Backend's refusal into an ApiError with its message", async () => {
    server.use(
      http.get(apiUrl('/v1/staff/patients'), () =>
        apiError(403, "This account can't use the care portal."),
      ),
    );

    const error = await listPatients().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 403,
      message: "This account can't use the care portal.",
    });
  });

  it('rejects an out-of-range page size, as the Backend does', async () => {
    await expect(listPatients({ limit: 0 })).rejects.toMatchObject({ status: 422 });
  });
});
