import { describe, it, expect } from 'vitest';
import {
  currencyDecimals,
  formatMoney,
  isPriceAmount,
  minorUnitsPerMajor,
  parseMajorAmount,
  priceInputStep,
  priceInputValue,
  toMajorUnits,
  toMinorUnits,
} from './money';

/** Intl puts a no-break space between a code and its number. */
const shown = (minor: number, currency: string) => formatMoney(minor, currency).replace(/\u00a0/g, ' ');

describe('currency scale', () => {
  it('follows Stripe, in any case', () => {
    expect(['usd', 'EUR', 'gbp'].map(currencyDecimals)).toEqual([2, 2, 2]);
    expect(['JPY', 'krw', 'vnd', 'mga'].map(currencyDecimals)).toEqual([0, 0, 0, 0]);
    expect(['kwd', 'BHD', 'jod', 'omr', 'tnd'].map(currencyDecimals)).toEqual([3, 3, 3, 3, 3]);
    expect(minorUnitsPerMajor('JPY')).toBe(1);
    expect(minorUnitsPerMajor('kwd')).toBe(1000);
  });

  it('keeps two decimals where Intl reports none but Stripe counts hundredths', () => {
    for (const code of ['huf', 'idr', 'cop', 'pkr', 'isk', 'ugx', 'all', 'mmk', 'lbp']) {
      expect(currencyDecimals(code), code).toBe(2);
    }
    // Charged as 500 rupiah if the scale ever came from Intl again.
    expect(toMinorUnits(50_000, 'idr')).toBe(5_000_000);
  });
});

describe('parseMajorAmount', () => {
  it('parses exact minor units without floating-point rounding', () => {
    expect(parseMajorAmount('19.99', 'usd')).toBe(1999);
    expect(parseMajorAmount('1000', 'jpy')).toBe(1000);
    expect(parseMajorAmount('1.001', 'kwd')).toBe(1001);
    expect(parseMajorAmount('5.120', 'kwd')).toBe(5120);
    expect(parseMajorAmount('1.2300', 'usd')).toBe(123);
    expect(parseMajorAmount('.50', 'usd')).toBe(50);
    expect(parseMajorAmount('-1.00', 'usd')).toBe(-100);
  });

  it('refuses finer non-zero digits, malformed input and unsafe amounts', () => {
    for (const [raw, code] of [
      ['0.005', 'usd'], ['0.5', 'jpy'], ['0.0005', 'kwd'],
      ['1e2', 'usd'], ['not-a-number', 'usd'], ['', 'usd'],
      ['9007199254740993', 'usd'],
    ] as const) {
      expect(parseMajorAmount(raw, code), `${raw} ${code}`).toBeNull();
    }
  });
});

describe('toMinorUnits', () => {
  it('scales by currency', () => {
    expect(toMinorUnits(19.99, 'usd')).toBe(1999);
    expect(toMinorUnits(1000, 'jpy')).toBe(1000);
    expect(toMinorUnits(5.12, 'kwd')).toBe(5120);
    expect(toMinorUnits(500, 'isk')).toBe(50_000);
  });

  it('rounds to an amount Stripe can charge', () => {
    expect(toMinorUnits(0.1 + 0.2, 'usd')).toBe(30);
    expect(toMinorUnits(19.005, 'usd')).toBe(1901);
    expect(toMinorUnits(99.5, 'jpy')).toBe(100);
    expect(toMinorUnits(5.124, 'kwd')).toBe(5120); // the last digit must be 0
    expect(toMinorUnits(5.126, 'kwd')).toBe(5130);
    expect(toMinorUnits(500.4, 'isk')).toBe(50_000); // no fractions
  });

  it('round-trips each kind of currency', () => {
    for (const [major, code] of [[19.99, 'usd'], [1000, 'jpy'], [5.12, 'kwd'], [500, 'isk']] as const) {
      expect(toMajorUnits(toMinorUnits(major, code), code)).toBe(major);
    }
  });
});

describe('isPriceAmount', () => {
  it('accepts only what can be charged as it stands', () => {
    expect(isPriceAmount(1999, 'usd')).toBe(true);
    expect(isPriceAmount(5120, 'kwd')).toBe(true);
    expect(isPriceAmount(5124, 'kwd')).toBe(false);
    expect(isPriceAmount(50_000, 'isk')).toBe(true);
    expect(isPriceAmount(50_050, 'isk')).toBe(false);
    expect(isPriceAmount(-1, 'usd')).toBe(false);
    expect(isPriceAmount(1.5, 'usd')).toBe(false);
  });
});

describe('formatMoney', () => {
  it('shows each kind of currency correctly', () => {
    expect(shown(1999, 'usd')).toBe('$19.99');
    expect(shown(1000, 'jpy')).toBe('¥1,000');
    expect(shown(5120, 'kwd')).toBe('KWD 5.120');
    expect(shown(2500, 'eur')).toBe('€25.00');
  });

  it('drops the zeros where the currency is written without decimals', () => {
    expect(shown(5_000_000, 'idr')).toBe('IDR 50,000');
    expect(shown(100_000, 'huf')).toBe('HUF 1,000');
    expect(shown(100_050, 'huf')).toBe('HUF 1,000.50'); // Stripe can charge this
    expect(shown(50_000, 'isk')).toBe('ISK 500');
  });
});

describe('price inputs', () => {
  it('offers a value and step the browser accepts', () => {
    expect([priceInputValue(1999, 'usd'), priceInputStep('usd')]).toEqual(['19.99', '0.01']);
    expect([priceInputValue(1000, 'jpy'), priceInputStep('jpy')]).toEqual(['1000', '1']);
    expect([priceInputValue(5120, 'kwd'), priceInputStep('kwd')]).toEqual(['5.120', '0.01']);
    expect([priceInputValue(50_000, 'isk'), priceInputStep('isk')]).toEqual(['500', '1']);
  });
});
