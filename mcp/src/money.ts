/**
 * Prices as an assistant sees them. The stored integer alone is easy to misread (1000
 * is $10.00 but ¥1,000), so results carry the formatted amount beside it.
 */
import { formatMoney, isPriceAmount, priceStep } from '../../src/money';
import { currencyName, normalizeCurrency } from '../../src/features/currency/currencies';

/** The unit, for tool and field descriptions. */
export const PRICE_UNIT =
  "price_cents is in the currency's smallest unit as Stripe counts it: 1999 is $19.99, " +
  '1000 is ¥1,000, 5120 is KWD 5.120, 5000000 is IDR 50,000.';

/** The same for fields an assistant only reads. */
export const AMOUNT_UNIT =
  "Fields ending in _cents count the currency's smallest unit: 1000 is $10.00, ¥1,000 or KWD 1.000.";

/** For the optional `currency` input, which never sets anything. */
export const CURRENCY_CHECK =
  'The currency you priced in, as a check: the call is refused unless it is the store currency.';

/**
 * Why a price must be refused, or null if it can be saved. `currency` is what the
 * assistant believes the store sells in: naming the wrong one means its number does too.
 */
export function priceProblem(
  storeCurrency: string,
  price: { price_cents?: number; currency?: string },
): string | null {
  const code = storeCurrency.toUpperCase();
  if (price.currency && normalizeCurrency(price.currency) !== storeCurrency) {
    return (
      `Nothing was saved. This store sells in ${currencyName(storeCurrency)} (${code}), ` +
      `not ${price.currency}. Send the price in ${code}.`
    );
  }
  if (price.price_cents !== undefined && !isPriceAmount(price.price_cents, storeCurrency)) {
    const step = priceStep(storeCurrency);
    const valid = Math.max(step, Math.round(price.price_cents / step) * step);
    return (
      `Nothing was saved. ${price.price_cents} is not a price that can be charged in ${code}: ` +
      `price_cents must be a multiple of ${step}. For example, ${valid} is ${formatMoney(valid, storeCurrency)}.`
    );
  }
  return null;
}
