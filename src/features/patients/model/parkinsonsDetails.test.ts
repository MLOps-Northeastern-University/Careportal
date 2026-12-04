import { describe, expect, it } from 'vitest';
import {
  canBeScored,
  describeParkinsonsDetails,
  parkinsonsChanges,
  parkinsonsDraft,
} from './parkinsonsDetails';

describe("Parkinson's side and DBS", () => {
  it('starts the form from what is known, with "unknown" for what is not', () => {
    expect(parkinsonsDraft({ affectedSide: 'left', dbs: null })).toEqual({
      affectedSide: 'left',
      dbs: 'unknown',
    });
  });

  it('sends only what changed, and null to clear', () => {
    const patient = { affectedSide: 'left' as const, dbs: false };
    expect(parkinsonsChanges({ affectedSide: 'left', dbs: 'no' }, patient)).toEqual({});
    expect(parkinsonsChanges({ affectedSide: 'right', dbs: 'yes' }, patient)).toEqual({
      affectedSide: 'right',
      dbs: true,
    });
    expect(parkinsonsChanges({ affectedSide: 'unknown', dbs: 'no' }, patient)).toEqual({
      affectedSide: null,
    });
  });

  it('says what is missing: the side is needed, DBS counts as no until set', () => {
    expect(describeParkinsonsDetails({ affectedSide: 'right', dbs: false })).toBe(
      'Right side, no DBS',
    );
    expect(describeParkinsonsDetails({ affectedSide: null, dbs: null })).toBe(
      'Side not set, DBS not set',
    );
    expect(canBeScored({ affectedSide: 'right', dbs: null })).toBe(true); // DBS not set counts as no
    expect(canBeScored({ affectedSide: null, dbs: true })).toBe(false);
    expect(canBeScored({ affectedSide: 'right', dbs: true })).toBe(true);
  });
});
