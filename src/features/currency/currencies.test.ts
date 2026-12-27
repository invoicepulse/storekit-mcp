import { describe, it, expect } from 'vitest';
import { isPriceAmount, toMajorUnits } from '../../money';
import {
  CURRENCY_CODES,
  currencyName,
  currencyOptions,
  normalizeCurrency,
  sampleAmount,
  savedCurrency,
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

  it('reads a saved code as it is, and only a missing one as dollars', () => {
    expect(savedCurrency(undefined)).toBe('usd');
    expect(savedCurrency('JPY')).toBe('jpy');
    expect(savedCurrency('bgn')).toBe('bgn');
  });

  it('names every currency for the picker', () => {
    expect(currencyName('kwd')).toBe('Kuwaiti Dinar');
    expect(currencyOptions().find((o) => o.code === 'jpy')?.label).toBe('JPY – Japanese Yen');
    // A misspelled code has no name, so Intl hands the code back.
    for (const { code, label } of currencyOptions()) {
      expect(label).not.toBe(`${code.toUpperCase()} – ${code.toUpperCase()}`);
    }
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

  it('is never a handful of units in a currency too small for decimals', () => {
    for (const code of CURRENCY_CODES) {
      const { maximumFractionDigits } = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
      }).resolvedOptions();
      if (maximumFractionDigits === 0) {
        expect(toMajorUnits(sampleAmount(500, code), code), code).toBeGreaterThanOrEqual(100);
      }
    }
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
