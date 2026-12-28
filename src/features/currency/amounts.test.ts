import { describe, expect, it } from 'vitest';
import { amountProblem, priceProblem } from './amounts';

describe('a price sent over MCP', () => {
  it('may name the store currency, in any case', () => {
    expect(priceProblem('kwd', { price_cents: 5120, currency: ' KWD ' })).toBeNull();
  });

  it('is refused when it was worked out in another currency', () => {
    expect(priceProblem('kwd', { price_cents: 1999, currency: 'usd' })).toBe(
      'Nothing was saved. This store sells in Kuwaiti Dinar (KWD), not usd. Send the price in KWD.',
    );
    expect(priceProblem('usd', { currency: 'xyz' })).toMatch(/^Nothing was saved\./);
  });

  it('may name a currency that has since left the list, if the store still sells in it', () => {
    expect(priceProblem('bgn', { price_cents: 2000, currency: 'BGN' })).toBeNull();
  });
});

describe('an amount Stripe cannot charge', () => {
  it('is refused with the field and the nearest one it can', () => {
    expect(amountProblem(550, 'isk', 'amount_cents')?.replaceAll('\u00a0', ' ')).toBe(
      'Nothing was saved. 550 is not a price that can be charged in ISK: amount_cents must be ' +
        'a multiple of 100. For example, 600 is ISK 6.',
    );
    expect(amountProblem(600, 'isk', 'amount_cents')).toBeNull();
  });
});
