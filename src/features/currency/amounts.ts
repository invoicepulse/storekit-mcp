/**
 * Why an amount sent over MCP cannot be saved. Admin's forms round what the merchant
 * types to something chargeable. An assistant sends the stored number itself, so a wrong
 * one is refused and explained instead of quietly changed.
 */
import { formatMoney, isPriceAmount, priceStep } from '../../money.ts';
import { currencyName } from './currencies.ts';

/** `field` is the name of the input the amount came in. Null when it can be charged. */
export function amountProblem(amount: number, currency: string, field: string): string | null {
  if (isPriceAmount(amount, currency)) return null;
  const code = currency.toUpperCase();
  const step = priceStep(currency);
  const valid = Math.max(step, Math.round(amount / step) * step);
  return (
    `Nothing was saved. ${amount} is not a price that can be charged in ${code}: ` +
    `${field} must be a multiple of ${step}. For example, ${valid} is ${formatMoney(valid, currency)}.`
  );
}

/**
 * Why a product price must be refused, or null if it can be saved. `currency` is what the
 * assistant believes the store sells in: naming the wrong one means its number does too.
 */
export function priceProblem(
  storeCurrency: string,
  price: { price_cents?: number; currency?: string },
): string | null {
  // Not normalizeCurrency(): a store may still sell in a currency that has left the list.
  if (price.currency && price.currency.trim().toLowerCase() !== storeCurrency) {
    const code = storeCurrency.toUpperCase();
    return (
      `Nothing was saved. This store sells in ${currencyName(storeCurrency)} (${code}), ` +
      `not ${price.currency}. Send the price in ${code}.`
    );
  }
  return price.price_cents === undefined
    ? null
    : amountProblem(price.price_cents, storeCurrency, 'price_cents');
}
