/**
 * Pure money math. NO imports, so unit-tested code and the product page's client
 * script can use it without pulling in the Cloudflare runtime.
 *
 * Money is an integer in the units of Stripe's `amount`: cents for USD, whole yen
 * for JPY, thousandths for KWD. That integer travels from the form to the payment
 * provider and back without conversion.
 *
 * The scale is this table, never Intl's. Intl takes its decimals from the runtime's
 * ICU data, which changes between releases and disagrees with Stripe: Node 22 says
 * HUF, IDR and COP have none while Stripe expects two, so a 50,000 IDR product would
 * be charged as 500. Source: https://docs.stripe.com/currencies (December 2026).
 */
const ZERO_DECIMAL = new Set(
  'BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '),
);
const THREE_DECIMAL = new Set('BHD JOD KWD OMR TND'.split(' '));
/** These have no fractions, but Stripe still counts hundredths: 5 ISK is 500. */
const WHOLE_ONLY = new Set(['ISK', 'UGX']);

/** Decimal places in a currency's stored amount (2 USD, 0 JPY, 3 KWD). */
export function currencyDecimals(currency: string): number {
  const code = currency.toUpperCase();
  return ZERO_DECIMAL.has(code) ? 0 : THREE_DECIMAL.has(code) ? 3 : 2;
}

/** Minor units per major unit (100 USD, 1 JPY, 1000 KWD). */
export function minorUnitsPerMajor(currency: string): number {
  return 10 ** currencyDecimals(currency);
}

/**
 * Parse an exact major-unit decimal into minor units without binary rounding.
 * Extra fractional zeroes are harmless; any other digit finer than the currency
 * supports is refused. Null means the input is not an exact, safe-integer amount.
 */
export function parseMajorAmount(value: string, currency: string): number | null {
  const match = /^(-?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(value.trim());
  if (!match) return null;
  const decimals = currencyDecimals(currency);
  const whole = match[2] ?? '0';
  const fraction = match[3] ?? match[4] ?? '';
  if (/[1-9]/.test(fraction.slice(decimals))) return null;
  const minorFraction = fraction.slice(0, decimals).padEnd(decimals, '0');
  const minor = Number(whole) * minorUnitsPerMajor(currency) + Number(minorFraction || 0);
  if (!Number.isSafeInteger(minor)) return null;
  return match[1] ? -minor : minor;
}

/**
 * The smallest step a price can move by, in minor units. Stripe refuses anything
 * finer: three-decimal amounts must end in 0, and ISK and UGX must be whole.
 */
export function priceStep(currency: string): number {
  const code = currency.toUpperCase();
  return THREE_DECIMAL.has(code) ? 10 : WHOLE_ONLY.has(code) ? 100 : 1;
}

/** True for an amount that can be stored as a price and charged as it stands. */
export function isPriceAmount(minor: number, currency: string): boolean {
  return Number.isSafeInteger(minor) && minor >= 0 && minor % priceStep(currency) === 0;
}

/** Major-unit number → minor units, rounded to a chargeable step
 *  (19.99 USD → 1999; 1000 JPY → 1000; 5.124 KWD → 5120). */
export function toMinorUnits(major: number, currency: string): number {
  const step = priceStep(currency);
  return Math.round((major * minorUnitsPerMajor(currency)) / step) * step;
}

/** Minor units → major-unit number (1999 USD → 19.99; 1000 JPY → 1000). */
export function toMajorUnits(minor: number, currency: string): number {
  return minor / minorUnitsPerMajor(currency);
}

/** `step` for a price input: "0.01" for USD and KWD, "1" for JPY and ISK. */
export function priceInputStep(currency: string): string {
  return String(toMajorUnits(priceStep(currency), currency));
}

/** `value` for a price input: "19.99" USD, "1000" JPY, "5.120" KWD, "500" ISK. */
export function priceInputValue(minor: number, currency: string): string {
  const wholeOnly = priceStep(currency) === minorUnitsPerMajor(currency);
  return toMajorUnits(minor, currency).toFixed(wholeOnly ? 0 : currencyDecimals(currency));
}

// `new Intl.NumberFormat` is expensive to construct, so cache one formatter per
// currency and reuse it (a product listing calls this once per item).
const priceFormatters = new Map<string, Intl.NumberFormat>();

function priceFormatter(code: string): Intl.NumberFormat {
  const options: Intl.NumberFormatOptions = { style: 'currency', currency: code };
  const digits = currencyDecimals(code);
  // HUF, IDR and others are written without decimals although Stripe counts
  // hundredths. Intl knows that custom, so drop the zeros of a whole amount there.
  // This decides presentation only: the digits above never come from Intl.
  const wholeByCustom =
    digits > 0 && new Intl.NumberFormat('en-US', options).resolvedOptions().maximumFractionDigits === 0;
  return new Intl.NumberFormat('en-US', {
    ...options,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    ...(wholeByCustom && { trailingZeroDisplay: 'stripIfInteger' as const }),
  });
}

/**
 * Format minor units for display. The currency is always explicit: the store's for
 * live prices, the order's own for anything already paid.
 */
export function formatMoney(minor: number, currency: string): string {
  const code = currency.toUpperCase();
  let formatter = priceFormatters.get(code);
  if (!formatter) priceFormatters.set(code, (formatter = priceFormatter(code)));
  return formatter.format(toMajorUnits(minor, code));
}
