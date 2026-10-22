import { describe, expect, it } from 'vitest';
import {
  checkPrescription,
  draftsFromPrescription,
  PRESCRIPTION_LIMITS,
  type MedicineDraft,
} from './prescriptionForm';

const draft = (fields: Partial<MedicineDraft>): MedicineDraft => ({
  key: 'k',
  name: 'Levodopa/Carbidopa',
  dose: '100/25 mg',
  times: '7 am, 3 pm',
  ...fields,
});

describe('draftsFromPrescription', () => {
  it('shows saved times the way staff read them', () => {
    expect(
      draftsFromPrescription([
        { id: 'm1', name: 'Rasagiline', dose: '1 mg', times: ['08:00', '20:30'] },
      ]),
    ).toEqual([{ key: 'm1', name: 'Rasagiline', dose: '1 mg', times: '8 am, 8:30 pm' }]);
  });
});

describe('checkPrescription', () => {
  it("returns the medicines in the Backend's form", () => {
    expect(checkPrescription([draft({ name: ' Rasagiline ', times: '8 am' })])).toEqual({
      ok: true,
      medicines: [{ name: 'Rasagiline', dose: '100/25 mg', times: ['08:00'] }],
    });
  });

  it('allows an empty list, which stops every medicine', () => {
    expect(checkPrescription([])).toEqual({ ok: true, medicines: [] });
  });

  it('says what is wrong with each row, and only the rows that are wrong', () => {
    const check = checkPrescription([
      draft({}),
      draft({ name: ' ', dose: '', times: '7 am, lunch' }),
    ]);

    expect(check).toEqual({
      ok: false,
      errors: [
        {},
        {
          name: 'Enter the medicine.',
          dose: 'Enter the dose, for example 100/25 mg.',
          times: `"lunch" isn't a time. Use 7 am or 07:00.`,
        },
      ],
    });
  });

  it('needs at least one time', () => {
    expect(checkPrescription([draft({ times: ' , ' })])).toMatchObject({
      ok: false,
      errors: [{ times: 'Enter at least one time.' }],
    });
  });

  it("keeps to the Backend's limits", () => {
    const thirteenTimes = Array.from({ length: 13 }, (_, hour) => `${hour + 6}:00`).join(', ');
    expect(
      checkPrescription([
        draft({ name: 'x'.repeat(PRESCRIPTION_LIMITS.nameLength + 1), times: thirteenTimes }),
      ]),
    ).toMatchObject({
      ok: false,
      errors: [{ name: 'Use at most 200 characters.', times: 'Use at most 12 times a day.' }],
    });
  });
});
