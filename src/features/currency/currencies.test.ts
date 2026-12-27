import { describe, it, expect } from 'vitest';
import { isPriceAmount } from '../../money';
import {
  CURRENCY_CODES,
  currencyName,
  currencyOptions,
  normalizeCurrency,
  sampleAmount,
} from './currencies';

describe('supported currencies', () => {
  it('is the list Stripe publishes, each once', () => {
    expect(CURRENCY_CODES).toHaveLength(139);
    expect(new Set(CURRENCY_CODES).size).toBe(139);
    for (const code of ['usd', 'eur', 'jpy', 'kwd', 'xcg']) expect(CURRENCY_CODES).toContain(code);
    // Bulgaria uses the euro since 2026, and Stripe dropped the lev.
    expect(CURRENCY_CODES).not.toContain('bgn');
  });

  it('normalizes case and refuses anything else', () => {
    expect(normalizeCurrency(' JPY ')).toBe('jpy');
    for (const bad of ['', 'xyz', 'us', 'usd;', null, undefined, 42]) {
      expect(normalizeCurrency(bad), String(bad)).toBeNull();
    }
  });

  it('names every currency for the picker', () => {
    expect(currencyName('kwd')).toBe('Kuwaiti Dinar');
    expect(currencyOptions().find((o) => o.code === 'jpy')?.label).toBe('JPY – Japanese Yen');
    expect(currencyOptions()).toHaveLength(CURRENCY_CODES.length);
  });
});

describe('sampleAmount', () => {
  it('turns our dollar samples into plausible local prices', () => {
    expect(sampleAmount(2400, 'usd')).toBe(2400);
    expect(sampleAmount(2400, 'eur')).toBe(2400);
    expect(sampleAmount(2400, 'jpy')).toBe(2400); // ¥2,400
    expect(sampleAmount(2400, 'kwd')).toBe(24_000); // KWD 24.000
    expect(sampleAmount(2400, 'idr')).toBe(24_000_000); // IDR 240,000
  });

  it('is chargeable and never zero in every currency', () => {
    for (const code of CURRENCY_CODES) {
      for (const cents of [500, 1299, 2400]) {
        const amount = sampleAmount(cents, code);
        expect(amount > 0 && isPriceAmount(amount, code), `${code} ${cents}`).toBe(true);
      }
    }
  });
});
