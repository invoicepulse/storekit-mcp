import { expect, it } from 'vitest';
import { formatMoney } from '../../src/money';
import { PRICE_UNIT } from './money';

// An assistant works out every amount from these examples, so each has to be what the
// store would show for that number.
it('explains the unit with examples that are true', () => {
  const examples: Array<[number, string]> = [
    [1999, 'usd'],
    [1000, 'jpy'],
    [5120, 'kwd'],
    [50_000, 'isk'],
    [5_000_000, 'idr'],
  ];
  for (const [amount, currency] of examples) {
    const shown = formatMoney(amount, currency).replaceAll('\u00a0', ' ');
    expect(PRICE_UNIT).toContain(`${amount} is ${shown}`);
  }
});
