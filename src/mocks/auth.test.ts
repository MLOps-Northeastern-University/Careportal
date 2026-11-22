import { describe, expect, it } from 'vitest';
import backendContract from '../../openapi/backend.json';
import proposedContract from '../../openapi/proposed.json';
import { fakeIdToken } from './fakeAccounts';
import { apiUrl } from './http';

/*
 * Every staff and admin endpoint in both contracts, checked without a token and
 * with the wrong one. The portal is built and tested against this fake API, so if
 * it let a call through, a screen could rely on something the Backend refuses.
 * New endpoints are picked up from the contracts: none can be added unchecked.
 */

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const SOME_ID = '00000000-0000-4000-8000-000000000000';
const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

interface Endpoint {
  method: (typeof METHODS)[number];
  path: string;
}

function endpointsOf(contract: { paths: Record<string, object> }, prefix: string): Endpoint[] {
  return Object.entries(contract.paths)
    .filter(([path]) => path.startsWith(prefix))
    .flatMap(([path, operations]) =>
      METHODS.filter((method) => method in operations).map((method) => ({ method, path })),
    );
}

const STAFF = [
  ...endpointsOf(backendContract, '/v1/staff'),
  ...endpointsOf(proposedContract, '/v1/staff'),
];
const ADMIN = [
  ...endpointsOf(backendContract, '/v1/admin'),
  ...endpointsOf(proposedContract, '/v1/admin'),
];

function call({ method, path }: Endpoint, authorization?: string) {
  const url = apiUrl(
    path
      .replace('{patient_id}', MARIA)
      .replace('{day}', '2026-10-20')
      .replace(/\{[a-z_]+\}/g, SOME_ID) as `/${string}`,
  );
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (authorization) headers.set('Authorization', authorization);
  return fetch(url, {
    method: method.toUpperCase(),
    headers,
    body: method === 'get' || method === 'delete' ? undefined : '{}',
  });
}

const bearer = (uid: string) => `Bearer ${fakeIdToken(uid)}`;
const name = ({ method, path }: Endpoint) => `${method.toUpperCase()} ${path}`;

describe('The fake API checks sign-in on every endpoint, like the Backend', () => {
  it('covers the contracts', () => {
    expect(STAFF.length).toBeGreaterThan(25);
    expect(ADMIN.length).toBeGreaterThan(5);
  });

  it.each([...STAFF, ...ADMIN].map((e) => [name(e), e] as const))(
    '%s: refuses no token, a forged one, and a turned-off account',
    async (_, endpoint) => {
      const statuses: Record<string, number> = {};
      for (const authorization of [
        undefined,
        'Bearer',
        'Bearer not-a-token',
        `Basic ${btoa('nurse@mednova-hospital.org:mednova-demo')}`,
        // A token for an account that doesn't exist.
        bearer('fake-staff-root'),
        // The uid on its own, without the token around it.
        'Bearer fake-staff-nurse',
        bearer('fake-staff-former'),
      ]) {
        statuses[String(authorization)] = (await call(endpoint, authorization)).status;
      }
      expect(new Set(Object.values(statuses))).toEqual(new Set([401]));
    },
  );

  it.each(STAFF.map((e) => [name(e), e] as const))(
    '%s: refuses admins and accounts with no role',
    async (_, endpoint) => {
      const statuses: Record<string, number> = {};
      for (const uid of ['fake-staff-admin', 'fake-staff-new']) {
        statuses[uid] = (await call(endpoint, bearer(uid))).status;
      }
      expect(statuses).toEqual({ 'fake-staff-admin': 403, 'fake-staff-new': 403 });
    },
  );

  it.each(ADMIN.map((e) => [name(e), e] as const))(
    '%s: refuses nurses, doctors and accounts with no role',
    async (_, endpoint) => {
      const statuses: Record<string, number> = {};
      for (const uid of ['fake-staff-nurse', 'fake-staff-doctor', 'fake-staff-new']) {
        statuses[uid] = (await call(endpoint, bearer(uid))).status;
      }
      expect(statuses).toEqual({
        'fake-staff-nurse': 403,
        'fake-staff-doctor': 403,
        'fake-staff-new': 403,
      });
    },
  );

  it('never says why a token was refused', async () => {
    const [endpoint] = STAFF;
    const bodies = await Promise.all(
      [undefined, 'Bearer not-a-token', bearer('fake-staff-former')].map(async (authorization) =>
        (await call(endpoint!, authorization)).json(),
      ),
    );

    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
  });
});
