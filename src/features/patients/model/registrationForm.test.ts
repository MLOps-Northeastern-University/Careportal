import { describe, expect, it } from 'vitest';
import { checkRegistration, emptyRegistration, type RegistrationDraft } from './registrationForm';

const filled: RegistrationDraft = {
  fullName: ' Bahadur Washington ',
  phone: '+1 (555) 0199',
  age: '67',
  sex: 'male',
  monitoringDays: '30',
  affectedSide: 'unknown',
  dbs: 'unknown',
};

describe('checkRegistration', () => {
  it("returns the patient in the portal's form, for Parkinson's", () => {
    expect(checkRegistration(filled)).toEqual({
      ok: true,
      patient: {
        fullName: 'Bahadur Washington',
        phone: '+1 (555) 0199',
        age: 67,
        sex: 'male',
        conditions: ['parkinsons'],
        monitoringDays: 30,
        affectedSide: null,
        dbs: null,
      },
    });
  });

  it('leaves the side and DBS not known unless chosen, since they are often learned later', () => {
    expect(emptyRegistration()).toMatchObject({ affectedSide: 'unknown', dbs: 'unknown' });
    expect(checkRegistration({ ...filled, affectedSide: 'left', dbs: 'no' })).toMatchObject({
      ok: true,
      patient: { affectedSide: 'left', dbs: false },
    });
  });

  it('starts with 30 monitoring days, as the Backend does', () => {
    expect(emptyRegistration().monitoringDays).toBe('30');
  });

  it('says what each empty field needs', () => {
    expect(checkRegistration({ ...emptyRegistration(), monitoringDays: '' })).toEqual({
      ok: false,
      errors: {
        fullName: "Enter the patient's full name.",
        phone: 'Enter a phone number the care team can reach them on.',
        age: 'Enter an age from 0 to 120.',
        sex: 'Choose one.',
        monitoringDays: 'Enter 1 to 90 days.',
      },
    });
  });

  it("keeps to the Backend's limits", () => {
    const check = (change: Partial<RegistrationDraft>) =>
      checkRegistration({ ...filled, ...change });

    expect(check({ phone: 'call me' })).toMatchObject({
      errors: { phone: 'Use only digits, spaces, +, - and brackets.' },
    });
    expect(check({ phone: '555' })).toMatchObject({ errors: { phone: 'Use 7 to 30 characters.' } });
    expect(check({ age: '121' })).toMatchObject({ errors: { age: 'Enter an age from 0 to 120.' } });
    expect(check({ age: '6.5' }).ok).toBe(false);
    expect(check({ monitoringDays: '91' })).toMatchObject({
      errors: { monitoringDays: 'Enter 1 to 90 days.' },
    });
    expect(check({ age: '0', monitoringDays: '1' }).ok).toBe(true);
  });
});
