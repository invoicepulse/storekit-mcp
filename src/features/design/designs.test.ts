import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN_ID, DESIGNS, isDesignId, resolveDesignId } from './designs';

describe('resolveDesignId', () => {
  it('keeps every design a merchant can choose', () => {
    for (const { id } of DESIGNS) expect(resolveDesignId(id)).toBe(id);
  });

  it.each([null, undefined, '', 'removed-design', 'Studio', '../default', 'constructor'])(
    'falls back to the default for %j',
    (saved) => {
      expect(resolveDesignId(saved)).toBe(DEFAULT_DESIGN_ID);
    },
  );
});

describe('isDesignId', () => {
  it('rejects anything that is not a listed id, including non-strings from a form', () => {
    for (const value of [null, undefined, 1, {}, [], 'nope', 'default ']) {
      expect(isDesignId(value)).toBe(false);
    }
  });
});
