import { describe, expect, it } from 'vitest';
import { findMedicine, normaliseMedicineName, PARKINSONS_MEDICINES } from './parkinsonsMedicines';
import {
  checkPrescription,
  draftsFromPrescription,
  nextDoseTime,
  OTHER,
  PRESCRIPTION_LIMITS,
  type MedicineDraft,
} from './prescriptionForm';

const draft = (fields: Partial<MedicineDraft>): MedicineDraft => ({
  key: 'k',
  medicine: 'Carbidopa/levodopa',
  otherName: '',
  strength: '25/100 mg',
  otherDose: '',
  times: ['07:00', '15:00'],
  ...fields,
});

describe('the listed medicines', () => {
  it('are by the names the dose table knows, each once', () => {
    const names = PARKINSONS_MEDICINES.map((m) => normaliseMedicineName(m.name));
    expect(new Set(names).size).toBe(names.length);
    // Names the model's dose table (ledd.yaml, mednova) maps, in either order of a combination.
    expect(findMedicine('Levodopa / Carbidopa')?.name).toBe('Carbidopa/levodopa');
    expect(findMedicine('carbidopa/levodopa cr')?.name).toBe('Carbidopa/levodopa CR');
    expect(findMedicine('Pramipexole')?.strengths).toContain('0.25 mg');
    expect(findMedicine('Sinemet')).toBeUndefined();
  });
});

describe('draftsFromPrescription', () => {
  it('picks the listed medicine and strength, and keeps the rest as Other', () => {
    expect(
      draftsFromPrescription([
        { id: 'm1', name: 'Rasagiline', dose: '1 mg', times: ['08:00', '20:30'] },
        { id: 'm2', name: 'Levodopa/Carbidopa', dose: '100/25 mg', times: ['07:00'] },
        { id: 'm3', name: 'Vitamin D', dose: '1000 IU', times: ['09:00'] },
      ]),
    ).toEqual([
      {
        key: 'm1',
        medicine: 'Rasagiline',
        otherName: '',
        strength: '1 mg',
        otherDose: '',
        times: ['08:00', '20:30'],
      },
      {
        key: 'm2',
        medicine: 'Carbidopa/levodopa',
        otherName: '',
        strength: OTHER,
        otherDose: '100/25 mg',
        times: ['07:00'],
      },
      {
        key: 'm3',
        medicine: OTHER,
        otherName: 'Vitamin D',
        strength: OTHER,
        otherDose: '1000 IU',
        times: ['09:00'],
      },
    ]);
  });
});

describe('checkPrescription', () => {
  it("returns the medicines in the Backend's form, times earliest first and each once", () => {
    expect(checkPrescription([draft({ times: ['15:00', '07:00', '15:00'] })])).toEqual({
      ok: true,
      medicines: [{ name: 'Carbidopa/levodopa', dose: '25/100 mg', times: ['07:00', '15:00'] }],
    });
    expect(
      checkPrescription([
        draft({ medicine: OTHER, otherName: ' Vitamin D ', strength: OTHER, otherDose: '1000 IU' }),
      ]),
    ).toMatchObject({ ok: true, medicines: [{ name: 'Vitamin D', dose: '1000 IU' }] });
  });

  it('allows an empty list, which stops every medicine', () => {
    expect(checkPrescription([])).toEqual({ ok: true, medicines: [] });
  });

  it('says what is missing in each row, and only the rows that are wrong', () => {
    expect(
      checkPrescription([draft({}), draft({ medicine: '', strength: '', times: [] })]),
    ).toEqual({
      ok: false,
      errors: [
        {},
        {
          name: 'Choose the medicine.',
          dose: 'Choose the strength.',
          times: 'Add at least one time.',
        },
      ],
    });
    expect(
      checkPrescription([
        draft({
          medicine: OTHER,
          otherName: ' ',
          strength: OTHER,
          otherDose: '',
          times: ['08:00', ''],
        }),
      ]),
    ).toEqual({
      ok: false,
      errors: [
        {
          name: 'Enter the medicine.',
          dose: 'Enter the dose, for example 100/25 mg.',
          times: 'Set each time, or remove it.',
        },
      ],
    });
  });

  it("keeps to the Backend's limits", () => {
    const thirteenTimes = Array.from(
      { length: 13 },
      (_, i) => `${String(i + 6).padStart(2, '0')}:00`,
    );
    expect(
      checkPrescription([
        draft({
          medicine: OTHER,
          otherName: 'x'.repeat(PRESCRIPTION_LIMITS.nameLength + 1),
          times: thirteenTimes,
        }),
      ]),
    ).toMatchObject({
      ok: false,
      errors: [{ name: 'Use at most 200 characters.', times: 'Use at most 12 times a day.' }],
    });
  });
});

describe('nextDoseTime', () => {
  it('starts four hours after the latest, at 8 am for the first, and never past 11 pm', () => {
    expect(nextDoseTime([])).toBe('08:00');
    expect(nextDoseTime(['07:00', '15:30'])).toBe('19:30');
    expect(nextDoseTime(['22:00'])).toBe('23:00');
  });
});
