import { describe, expect, it } from 'vitest';
import { describeFlag } from './flags';

describe('describeFlag', () => {
  it.each([
    ['off_time_increase', 1.3, 'needs_review', 'Off time up 1.3 h a day'],
    ['dyskinesia_time', 3.1, 'needs_review', 'Dyskinesia 3.1 h a day'],
    ['doses_not_logged', 0.29, 'needs_review', '29% of doses not logged'],
    ['fall_reported', undefined, 'needs_review', 'Fall reported'],
    ['low_wear_time', 0.54, 'data_issue', 'Watch worn 54% this week'],
    ['not_synced', 3, 'data_issue', 'Not synced for 3 days'],
    ['stable', undefined, 'stable', 'Stable against baseline'],
  ])('describes %s', (kind, value, group, text) => {
    expect(describeFlag({ kind, value })).toEqual({ group, text, known: true });
  });

  it('still reads well when the Backend sends no value', () => {
    expect(describeFlag({ kind: 'off_time_increase' }).text).toBe('Off time up');
    expect(describeFlag({ kind: 'low_wear_time' }).text).toBe('Watch not worn enough');
  });

  it('shows a kind it does not know yet as "Needs review" instead of hiding it', () => {
    expect(describeFlag({ kind: 'freezing_increase', value: 2 })).toEqual({
      group: 'needs_review',
      text: 'Needs review',
      known: false,
    });
  });

  it('does not treat built-in object keys as flag kinds', () => {
    expect(describeFlag({ kind: 'toString' }).known).toBe(false);
  });
});
