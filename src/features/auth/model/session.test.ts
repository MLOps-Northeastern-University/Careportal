import { describe, expect, it } from 'vitest';
import { isHospitalEmail } from './hospitalEmail';
import { canUse, homePath } from './session';

describe('canUse', () => {
  it('lets clinicians see patients and admins the admin area, and no more', () => {
    expect(canUse({ role: 'nurse' }, 'patients')).toBe(true);
    expect(canUse({ role: 'doctor' }, 'patients')).toBe(true);
    expect(canUse({ role: 'admin' }, 'patients')).toBe(false);
    expect(canUse({ role: 'admin' }, 'admin')).toBe(true);
    expect(canUse({ role: 'doctor' }, 'admin')).toBe(false);
    expect(canUse({ role: null }, 'patients')).toBe(false);
  });
});

describe('homePath', () => {
  it('starts each role where its work is', () => {
    expect(homePath({ role: 'nurse' })).toBe('/patients');
    expect(homePath({ role: 'admin' })).toBe('/admin/staff');
  });
});

describe('isHospitalEmail', () => {
  it("accepts the hospital's domain in any case, and nothing else", () => {
    expect(isHospitalEmail('nurse@mednova-hospital.org')).toBe(true);
    expect(isHospitalEmail('Nurse@MedNova-Hospital.ORG ')).toBe(true);
    expect(isHospitalEmail('nurse@gmail.com')).toBe(false);
    expect(isHospitalEmail('nurse@mednova-hospital.org.evil.com')).toBe(false);
    expect(isHospitalEmail('@mednova-hospital.org')).toBe(false);
    expect(isHospitalEmail('not an email')).toBe(false);
  });
});
