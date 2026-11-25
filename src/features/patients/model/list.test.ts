import { describe, expect, it } from 'vitest';
import { isPatientFilterId, visiblePatients } from './list';
import type { PatientSummary } from './patient';

function patient(fullName: string, flag?: PatientSummary['flag']): PatientSummary {
  return {
    id: fullName,
    fullName,
    conditions: ['parkinsons'],
    status: 'active',
    codeExpired: false,
    createdAt: new Date('2026-10-01T00:00:00Z'),
    enrolledAt: null,
    flag,
  };
}

const patients = [
  patient('Zoe Stable', { kind: 'stable' }),
  patient('Yan No Flag'),
  patient('Bea Review', { kind: 'off_time_increase', value: 1 }),
  patient('Cal Data', { kind: 'low_wear_time', value: 0.4 }),
  patient('Abe Review', { kind: 'fall_reported' }),
  patient('Dee Unknown', { kind: 'something_new' }),
];

const names = (list: PatientSummary[]) => list.map((p) => p.fullName);

describe('visiblePatients', () => {
  it('puts the most urgent first, then sorts by name, with unflagged patients last', () => {
    expect(names(visiblePatients(patients, 'all'))).toEqual([
      'Abe Review',
      'Bea Review',
      'Dee Unknown',
      'Cal Data',
      'Zoe Stable',
      'Yan No Flag',
    ]);
  });

  it('keeps only patients who need review, including unknown flag kinds', () => {
    expect(names(visiblePatients(patients, 'needs_review'))).toEqual([
      'Abe Review',
      'Bea Review',
      'Dee Unknown',
    ]);
  });

  it('keeps only patients with data issues', () => {
    expect(names(visiblePatients(patients, 'data_issue'))).toEqual(['Cal Data']);
  });

  it('does not change the list it is given', () => {
    const before = names(patients);
    visiblePatients(patients, 'needs_review');
    expect(names(patients)).toEqual(before);
  });
});

describe('isPatientFilterId', () => {
  it('accepts known filters only', () => {
    expect(isPatientFilterId('data_issue')).toBe(true);
    expect(isPatientFilterId('')).toBe(false);
    expect(isPatientFilterId('stable')).toBe(false);
  });
});
