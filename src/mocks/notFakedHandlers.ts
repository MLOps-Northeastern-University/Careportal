import { http } from 'msw/http';
import { requireClinician } from './auth';
import { apiError, apiUrl, fakeLatency } from './http';

/*
 * Backend endpoints the portal has no screens for yet: the care team, appointments,
 * lab results and patients' requests, and the patient search that keeps names out of
 * URLs. The fake API checks sign-in on them like the Backend, so the contract tests
 * cover every endpoint, then says they aren't faked. Fake one properly when a screen
 * uses it.
 */

const PATIENT = '/v1/staff/patients/:patientId';

const NOT_FAKED: [typeof http.get, `/${string}`][] = [
  [http.post, '/v1/staff/patients/search'],
  [http.get, `${PATIENT}/appointments`],
  [http.post, `${PATIENT}/appointments`],
  [http.post, `${PATIENT}/appointments/:appointmentId/cancel`],
  [http.get, `${PATIENT}/care-team`],
  [http.put, `${PATIENT}/care-team`],
  [http.get, `${PATIENT}/labs`],
  [http.post, `${PATIENT}/labs`],
  [http.get, `${PATIENT}/requests`],
  [http.post, `${PATIENT}/requests/:requestId/answer`],
];

export const notFakedHandlers = NOT_FAKED.map(([method, path]) =>
  method(apiUrl(path), async ({ request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    return apiError(501, 'The fake API has no data for this yet. Use the real Backend.');
  }),
);
