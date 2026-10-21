import { describe, expect, it } from 'vitest';
import { messageFromErrorBody } from './errors';

describe('messageFromErrorBody', () => {
  it('reads a plain FastAPI detail', () => {
    expect(messageFromErrorBody({ detail: 'Monitoring has ended.' }, 'fallback')).toBe(
      'Monitoring has ended.',
    );
  });

  it('reads the first message of a validation error', () => {
    expect(
      messageFromErrorBody({ detail: [{ msg: 'Field required' }, { msg: 'Other' }] }, 'fallback'),
    ).toBe('Field required');
  });

  it.each([
    ['no body', undefined],
    ['plain text', 'Bad gateway'],
    ['no detail', { error: 'x' }],
    ['empty detail', { detail: '  ' }],
    ['empty list', { detail: [] }],
    ['unexpected shape', { detail: [{ message: 'x' }] }],
  ])('falls back for %s', (_label, body) => {
    expect(messageFromErrorBody(body, 'fallback')).toBe('fallback');
  });
});
