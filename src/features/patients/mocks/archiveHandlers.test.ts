import { describe, expect, it } from 'vitest';
import { fakeAnsweredCheckIns } from '@/features/checkIns/mocks/handlers';
import { fakeIdToken } from '@/mocks/fakeAccounts';
import { apiUrl } from '@/mocks/http';
import { fakePatientsDb } from './fakeDb';

/*
 * The fake archive, restore and delete endpoints follow the Backend's rules, so the
 * screens built on them meet the same refusals. Sign-in checks are in mocks/auth.test.ts.
 */

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';

function call(
  method: string,
  path: string,
  { as = 'fake-staff-nurse', body = undefined as unknown } = {},
) {
  return fetch(apiUrl(path as `/${string}`), {
    method,
    headers: { Authorization: `Bearer ${fakeIdToken(as)}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const detail = async (response: Response) =>
  ((await response.json()) as { detail: unknown }).detail;
const deleteAs = (name: string, as = 'fake-staff-doctor') =>
  call('POST', `/v1/staff/patients/${WALTER}/delete`, { as, body: { confirm_name: name } });

describe('fake archive and restore', () => {
  it('refuses while monitoring is active, and twice', async () => {
    const active = await call('POST', `/v1/staff/patients/${MARIA}/archive`);
    expect(active.status).toBe(409);
    expect(await detail(active)).toBe('End monitoring before archiving this patient.');

    expect((await call('POST', `/v1/staff/patients/${WALTER}/archive`)).status).toBe(200);
    expect((await call('POST', `/v1/staff/patients/${WALTER}/archive`)).status).toBe(409);
  });

  it('cancels the code of a patient yet to enroll', async () => {
    const response = await call('POST', `/v1/staff/patients/${GEORGE}/archive`);
    expect(await response.json()).toMatchObject({ code_expires_at: null, code_expired: true });
  });

  it('lists archived patients only when asked, and only them', async () => {
    await call('POST', `/v1/staff/patients/${WALTER}/archive`);
    const main = await (await call('GET', '/v1/staff/patients')).json();
    const archived = await (await call('GET', '/v1/staff/patients?archived=true')).json();

    expect(main.patients.map((p: { id: string }) => p.id)).not.toContain(WALTER);
    expect(archived).toMatchObject({ total: 1, patients: [{ id: WALTER }] });
    expect(archived.patients[0].archived_at).toEqual(expect.any(String));
    expect((await call('GET', '/v1/staff/patients?archived=maybe')).status).toBe(422);
  });

  it('leaves archived patients out of the notifications, but not their own page', async () => {
    fakePatientsDb.archive(MARIA);
    expect(fakeAnsweredCheckIns(new Date()).some((c) => c.patient_id === MARIA)).toBe(true);
    const all = await (await call('GET', '/v1/staff/check-ins')).json();
    const own = await (await call('GET', `/v1/staff/check-ins?patient_id=${MARIA}`)).json();

    expect(all.some((c: { patient_id: string }) => c.patient_id === MARIA)).toBe(false);
    expect(own.length).toBeGreaterThan(0);
  });

  it('restores an archived patient only', async () => {
    expect((await call('POST', `/v1/staff/patients/${WALTER}/restore`)).status).toBe(409);
    fakePatientsDb.archive(WALTER);
    const response = await call('POST', `/v1/staff/patients/${WALTER}/restore`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ archived_at: null });
  });
});

describe('fake delete', () => {
  it('is for doctors only, and an archived patient only', async () => {
    expect((await deleteAs('Walter Kim', 'fake-staff-nurse')).status).toBe(403);
    expect((await deleteAs('Walter Kim', 'fake-staff-admin')).status).toBe(403);
    const notArchived = await deleteAs('Walter Kim');
    expect(notArchived.status).toBe(409);
    expect(await detail(notArchived)).toBe('Archive this patient before deleting them.');
  });

  it('needs their full name, whatever the case', async () => {
    fakePatientsDb.archive(WALTER);
    const wrong = await deleteAs('Walter');
    expect(wrong.status).toBe(422);
    expect(await detail(wrong)).toBe("The name doesn't match this patient's.");
    expect((await deleteAs('')).status).toBe(422);

    expect((await deleteAs('  walter KIM ')).status).toBe(204);
    expect(fakePatientsDb.find(WALTER)).toBeUndefined();
  });
});
