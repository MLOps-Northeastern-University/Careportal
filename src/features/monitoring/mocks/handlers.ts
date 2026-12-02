import { http, HttpResponse } from 'msw/http';
import type { FakePatient } from '@/features/patients/mocks/fixtures';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { requireClinician } from '@/mocks/auth';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, validationFailed } from '@/mocks/validation';
import { monitoringProfile } from './profiles';
import { simulateRawMovement } from './raw';
import {
  monitoringRange,
  simulateDay,
  simulateDoseResponse,
  simulateSummary,
  simulateTrend,
  type MonitoringRange,
} from './simulate';

/*
 * The fake monitoring endpoints, as in openapi/backend.json. Data is
 * simulated on request from each patient's profile, the same every time.
 */

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DAYS = { trend: 30, doseResponse: 14 };

type Found = { patient: FakePatient; range: MonitoringRange };

/** The patient and their days of data, or the error response the Backend would send. */
function findMonitoredPatient(patientId: string, now: Date): Found | Response {
  const badId = invalidUuid(patientId, 'patient_id');
  if (badId) return badId;
  const patient = fakePatientsDb.find(patientId);
  if (!patient) return apiError(404, 'No patient with this ID.');
  const range = monitoringRange(patient, now);
  if (!range) return apiError(404, "This patient hasn't started monitoring yet.");
  return { patient, range };
}

function daysParam(request: Request, fallback: number): number | Response {
  const raw = new URL(request.url).searchParams.get('days');
  if (raw === null) return fallback;
  const days = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!(days >= 1 && days <= 90)) {
    return validationFailed([
      { type: 'value_error', loc: ['query', 'days'], msg: 'Input should be between 1 and 90' },
    ]);
  }
  return days;
}

const getSummary = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/monitoring/summary'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const now = new Date();
    const found = findMonitoredPatient(params.patientId, now);
    if (found instanceof Response) return found;
    const profile = monitoringProfile(found.patient.id);
    return HttpResponse.json(simulateSummary(found.patient, profile, found.range, now));
  },
);

const getDay = http.get<{ patientId: string; day: string }>(
  apiUrl('/v1/staff/patients/:patientId/monitoring/days/:day'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const found = findMonitoredPatient(params.patientId, new Date());
    if (found instanceof Response) return found;
    if (!DAY_PATTERN.test(params.day) || Number.isNaN(Date.parse(params.day))) {
      return validationFailed([
        {
          type: 'date_from_datetime_parsing',
          loc: ['path', 'day'],
          msg: 'Input should be a valid date',
        },
      ]);
    }
    if (params.day < found.range.firstDay || params.day > found.range.lastDay) {
      return apiError(404, 'No monitoring data for this day.');
    }
    const profile = monitoringProfile(found.patient.id);
    return HttpResponse.json(simulateDay(found.patient, profile, found.range, params.day));
  },
);

const getTrend = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/monitoring/trend'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const found = findMonitoredPatient(params.patientId, new Date());
    if (found instanceof Response) return found;
    const days = daysParam(request, DEFAULT_DAYS.trend);
    if (days instanceof Response) return days;
    const profile = monitoringProfile(found.patient.id);
    return HttpResponse.json(simulateTrend(found.patient, profile, found.range, days));
  },
);

const getDoseResponse = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/monitoring/dose-response'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const found = findMonitoredPatient(params.patientId, new Date());
    if (found instanceof Response) return found;
    const days = daysParam(request, DEFAULT_DAYS.doseResponse);
    if (days instanceof Response) return days;
    const profile = monitoringProfile(found.patient.id);
    return HttpResponse.json(simulateDoseResponse(found.patient, profile, found.range, days));
  },
);

const getRaw = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/monitoring/raw'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const found = findMonitoredPatient(params.patientId, new Date());
    if (found instanceof Response) return found;
    const raw = new URL(request.url).searchParams.get('minutes');
    const minutes = raw === null ? 30 : /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (!(minutes >= 1 && minutes <= 7 * 24 * 60)) {
      return validationFailed([
        {
          type: 'value_error',
          loc: ['query', 'minutes'],
          msg: 'Input should be between 1 and 10080',
        },
      ]);
    }
    return HttpResponse.json(simulateRawMovement(new Date(), minutes));
  },
);

export const monitoringHandlers = [getSummary, getDay, getTrend, getDoseResponse, getRaw];
