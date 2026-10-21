import { http, HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';
import { apiUrl, fakeLatency } from '@/mocks/http';
import type { PatientSummaryResponse } from '../api/mappers';
import { patientFixtures } from './fixtures';

const STATUSES = ['pending', 'active', 'ended'] as const;

/** A FastAPI-style 422 for one invalid query parameter, as the real Backend sends it. */
function invalidQuery(name: string, msg: string) {
  return HttpResponse.json(
    { detail: [{ type: 'value_error', loc: ['query', name], msg }] },
    { status: 422 },
  );
}

function intParam(params: URLSearchParams, name: string, fallback: number): number | null {
  const raw = params.get(name);
  if (raw === null) return fallback;
  return /^-?\d+$/.test(raw) ? Number(raw) : null;
}

/**
 * GET /v1/staff/patients, behaving like the Backend's list_patients
 * (app/routers/staff_portal.py): status filter, case-insensitive name search,
 * newest first, limit 1–100, offset from 0.
 */
const listPatients = http.get(apiUrl('/v1/staff/patients'), async ({ request }) => {
  await fakeLatency();
  const params = new URL(request.url).searchParams;

  const status = params.get('status');
  if (status !== null && !(STATUSES as readonly string[]).includes(status)) {
    return invalidQuery('status', "Input should be 'pending', 'active' or 'ended'");
  }
  const search = params.get('search');
  if (search !== null && search.length > 100) {
    return invalidQuery('search', 'String should have at most 100 characters');
  }
  const limit = intParam(params, 'limit', 50);
  if (limit === null || limit < 1 || limit > 100) {
    return invalidQuery('limit', 'Input should be between 1 and 100');
  }
  const offset = intParam(params, 'offset', 0);
  if (offset === null || offset < 0) {
    return invalidQuery('offset', 'Input should be greater than or equal to 0');
  }

  const term = search?.trim().toLowerCase();
  const matching = patientFixtures
    .filter((p) => status === null || p.status === status)
    .filter((p) => !term || p.full_name.toLowerCase().includes(term))
    .toSorted((a, b) => b.created_at.localeCompare(a.created_at));

  const body: Omit<BackendSchemas['PatientList'], 'patients'> & {
    patients: PatientSummaryResponse[];
  } = {
    total: matching.length,
    patients: matching.slice(offset, offset + limit),
  };
  return HttpResponse.json(body);
});

export const patientHandlers = [listPatients];
