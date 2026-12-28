/**
 * Prices as an assistant sees them. The stored integer alone is easy to misread (1000
 * is $10.00 but ¥1,000), so results carry the formatted amount beside it.
 */

/**
 * The unit of every amount an assistant sends, for field descriptions. ISK and IDR are
 * there because Stripe counts hundredths for them, although nobody writes any.
 */
export const PRICE_UNIT =
  "in the currency's smallest unit as Stripe counts it: 1999 is $19.99, 1000 is ¥1,000, " +
  '5120 is KWD 5.120, 50000 is ISK 500, 5000000 is IDR 50,000';

/** The same for fields an assistant only reads. */
export const AMOUNT_UNIT =
  "Fields ending in _cents count the currency's smallest unit: 1000 is $10.00, ¥1,000 or KWD 1.000.";

/** For the optional `currency` input, which never sets anything. */
export const CURRENCY_CHECK =
  'The currency you priced in, as a check: the call is refused unless it is the store currency.';
