import { describe, expect, it } from 'vitest';
import { isSourceKind, sourceHref, SOURCE_KINDS } from './assistant';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

describe('sourceHref', () => {
  it.each(SOURCE_KINDS)("links %s to a part of the patient's own pages", (kind) => {
    const href = sourceHref(MARIA, { kind, label: 'Source', visitId: null });
    expect(href).toMatch(new RegExp(`^/patients/${MARIA}(/messages|#[a-z]+)$`));
  });
});

describe('isSourceKind', () => {
  it('knows only the kinds the portal can link to', () => {
    for (const kind of SOURCE_KINDS) expect(isSourceKind(kind)).toBe(true);
    for (const kind of ['javascript:alert(1)', 'https://evil.example', '', null, 1, 'VISIT']) {
      expect(isSourceKind(kind)).toBe(false);
    }
  });
});
