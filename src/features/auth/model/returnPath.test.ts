import { describe, expect, it } from 'vitest';
import { returnPath } from './returnPath';

const nurse = { role: 'nurse' } as const;
const admin = { role: 'admin' } as const;
const MARIA = '/patients/7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

describe('returnPath', () => {
  it('goes back to the page that asked for sign-in', () => {
    expect(returnPath(MARIA, nurse)).toBe(MARIA);
    expect(returnPath(`${MARIA}/messages?from=inbox#reply`, nurse)).toBe(
      `${MARIA}/messages?from=inbox#reply`,
    );
    expect(returnPath('/account', admin)).toBe('/account');
  });

  it('starts on the home page when there is nowhere to go back to', () => {
    expect(returnPath(undefined, nurse)).toBe('/patients');
    expect(returnPath(null, admin)).toBe('/admin/staff');
    expect(returnPath('', nurse)).toBe('/patients');
  });

  it.each([
    'https://evil.example/patients',
    'http://evil.example',
    '//evil.example/patients',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'patients',
    ' /patients',
  ])('never leaves the portal: %j', (from) => {
    expect(returnPath(from, nurse)).toBe('/patients');
  });

  it('ignores anything that is not text', () => {
    expect(returnPath({ pathname: '//evil.example' }, nurse)).toBe('/patients');
    expect(returnPath(['/admin'], admin)).toBe('/admin/staff');
  });

  it("doesn't go back to sign-in, which would loop", () => {
    expect(returnPath('/sign-in', nurse)).toBe('/patients');
    expect(returnPath('/sign-in/reset', nurse)).toBe('/patients');
    expect(returnPath('/sign-in?next=/admin', nurse)).toBe('/patients');
  });

  it("goes home instead of a page this account can't use", () => {
    // Someone else's page from before an idle sign-out, on a shared computer.
    expect(returnPath(MARIA, admin)).toBe('/admin/staff');
    expect(returnPath('/inbox', admin)).toBe('/admin/staff');
    expect(returnPath('/admin/audit', nurse)).toBe('/patients');
    expect(returnPath('/admin/audit', admin)).toBe('/admin/audit');
  });
});
