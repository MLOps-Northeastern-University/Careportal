import { describe, expect, it } from 'vitest';
import { fakeAudit } from '@/mocks/fakeAudit';
import { fakeIdToken } from '@/mocks/fakeAccounts';
import { apiUrl } from '@/mocks/http';
import { fakePatientsDb } from './fakeDb';

/*
 * The fake follow-up endpoints behave as openapi/PROPOSED.md (items 10 to 12) says,
 * so a screen built on them later can trust them. Sign-in checks are in mocks/auth.test.ts.
 */

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const FALL_ALERT = 'a1e2b3c4-0000-4000-8000-000000000001';

function call(method: string, path: string, body?: unknown) {
  return fetch(apiUrl(path as `/${string}`), {
    method,
    headers: {
      Authorization: `Bearer ${fakeIdToken('fake-staff-nurse')}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('fake alerts', () => {
  it('lists open alerts first, with the open count whatever the filter', async () => {
    const response = await call('GET', '/v1/staff/alerts?status=reviewed');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ alerts: [], open_count: 1 });

    const all = await (await call('GET', `/v1/staff/alerts?patient_id=${MARIA}`)).json();
    expect(all.alerts).toHaveLength(1);
    expect(all.alerts[0]).toMatchObject({ rule_id: 'FALL_REPORTED', status: 'open' });
  });

  it('refuses a filter or limit outside the contract', async () => {
    expect((await call('GET', '/v1/staff/alerts?status=closed')).status).toBe(422);
    expect((await call('GET', '/v1/staff/alerts?limit=0')).status).toBe(422);
    expect((await call('GET', '/v1/staff/alerts?patient_id=nope')).status).toBe(422);
  });

  it('reviews an alert once, by name, and audits it without the note', async () => {
    const response = await call('POST', `/v1/staff/alerts/${FALL_ALERT}/review`, {
      note: 'Called her; no injury.',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'reviewed',
      reviewed_by_name: expect.any(String),
      review_note: 'Called her; no injury.',
    });
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'alert.reviewed', patient_id: MARIA });
    expect(JSON.stringify(fakeAudit.all()[0])).not.toContain('no injury');

    const again = await call('POST', `/v1/staff/alerts/${FALL_ALERT}/review`, {});
    expect(again.status).toBe(409);
  });

  it('says so for an alert that does not exist', async () => {
    const response = await call(
      'POST',
      '/v1/staff/alerts/00000000-0000-4000-8000-000000000009/review',
    );
    expect(response.status).toBe(404);
  });
});

describe("fake patients' requests", () => {
  it("lists the patient's requests", async () => {
    const response = await call('GET', `/v1/staff/patients/${MARIA}/requests`);
    expect(response.status).toBe(200);
    expect((await response.json()).requests[0]).toMatchObject({
      request_id: 'req_1',
      status: 'open',
    });
  });

  it('books an appointment, and needs a time to do it', async () => {
    const path = `/v1/staff/patients/${MARIA}/requests/req_1/answer`;
    expect((await call('POST', path, { status: 'scheduled' })).status).toBe(422);
    expect(
      (await call('POST', path, { status: 'scheduled', appointment_start: 'soon' })).status,
    ).toBe(422);

    const response = await call('POST', path, {
      status: 'scheduled',
      appointment_start: '2026-11-12T09:30:00Z',
      location: 'Clinic B',
      note: 'See you Thursday.',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'scheduled',
      note: 'See you Thursday.',
      appointment: { start: '2026-11-12T09:30:00.000Z', location: 'Clinic B' },
    });
  });

  it('refuses to answer a closed request, or one that is not this patient’s', async () => {
    const path = `/v1/staff/patients/${MARIA}/requests/req_1/answer`;
    expect((await call('POST', path, { status: 'closed' })).status).toBe(200);
    expect((await call('POST', path, { status: 'called_back' })).status).toBe(409);
    expect(
      (
        await call('POST', `/v1/staff/patients/${MARIA}/requests/req_99/answer`, {
          status: 'closed',
        })
      ).status,
    ).toBe(404);
  });
});

describe('fake new enrollment code', () => {
  it('gives a patient waiting to enroll a new code, never auditing the code', async () => {
    const { patient } = fakePatientsDb.register(
      {
        full_name: 'Waiting Patient',
        phone: '+1 555 0199',
        age: 70,
        sex: 'male',
        conditions: ['parkinsons'],
        monitoring_days: 30,
      },
      'fake-staff-nurse',
    );

    const response = await call('POST', `/v1/staff/patients/${patient.id}/enrollment-code`);
    expect(response.status).toBe(201);
    const { one_time_code: code } = await response.json();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'enrollment.code_reissued' });
    expect(JSON.stringify(fakeAudit.all()[0])).not.toContain(code);
  });

  it('refuses once the patient has enrolled', async () => {
    const response = await call('POST', `/v1/staff/patients/${MARIA}/enrollment-code`);
    expect(response.status).toBe(409);
  });
});
