import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPreference, usePreference } from './preferences';

type Size = 'small' | 'large';
const isSize = (value: string): value is Size => value === 'small' || value === 'large';
const KEY = 'mednova.test-size';

afterEach(() => {
  localStorage.clear();
});

describe('createPreference', () => {
  it('reads back a saved choice', () => {
    localStorage.setItem(KEY, 'large');
    expect(createPreference(KEY, 'small', isSize).get()).toBe('large');
  });

  it.each(['huge', '', '<script>', '{"size":"large"}', 'LARGE'])(
    'ignores a stored value it would never save: %j',
    (stored) => {
      localStorage.setItem(KEY, stored);
      expect(createPreference(KEY, 'small', isSize).get()).toBe('small');
    },
  );

  it('saves a choice, and forgets it when back to the default', () => {
    const size = createPreference(KEY, 'small', isSize);

    size.set('large');
    expect(localStorage.getItem(KEY)).toBe('large');
    size.set('small');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('still works for this visit when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const size = createPreference(KEY, 'small', isSize);

    expect(size.get()).toBe('small');
    expect(() => size.set('large')).not.toThrow();
    expect(size.get()).toBe('large');
  });

  it('updates every screen using it', () => {
    const size = createPreference(KEY, 'small', isSize);
    const { result } = renderHook(() => usePreference(size));

    act(() => size.set('large'));

    expect(result.current).toBe('large');
  });
});
