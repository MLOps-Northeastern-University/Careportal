import { describe, expect, it } from 'vitest';
import { namesMatch } from './archive';

describe('namesMatch', () => {
  it('ignores case and spaces at either end', () => {
    expect(namesMatch('maria alvarez', 'Maria Alvarez')).toBe(true);
    expect(namesMatch('  MARIA ALVAREZ ', 'Maria Alvarez')).toBe(true);
  });

  it('needs the whole name', () => {
    expect(namesMatch('Maria', 'Maria Alvarez')).toBe(false);
    expect(namesMatch('Maria Alvarez Jr', 'Maria Alvarez')).toBe(false);
    expect(namesMatch('   ', '')).toBe(false);
  });
});
