/**
 * The currencies a store can sell in: every one Stripe can charge. Setup, Admin and
 * the settings reader all use this list, so a code is never valid in one place and
 * refused in another.
 *
 * Source: https://docs.stripe.com/currencies, read in December 2026 for every account
 * country it lists. BHD, JOD, KWD, OMR and TND appear only for accounts in the UAE.
 */
import { minorUnitsPerMajor, toMinorUnits } from '../../money.ts';

const CODES =
  'aed afn all amd ang aoa ars aud awg azn bam bbd bdt bhd bif bmd bnd bob brl bsd bwp byn bzd cad ' +
  'cdf chf clp cny cop crc cve czk djf dkk dop dzd egp etb eur fjd fkp gbp gel gip gmd gnf gtq gyd ' +
  'hkd hnl htg huf idr ils inr isk jmd jod jpy kes kgs khr kmf krw kwd kyd kzt lak lbp lkr lrd lsl ' +
  'mad mdl mga mkd mmk mnt mop mur mvr mwk mxn myr mzn nad ngn nio nok npr nzd omr pab pen pgk php ' +
  'pkr pln pyg qar ron rsd rub rwf sar sbd scr sek sgd shp sle sos srd std szl thb tjs tnd top try ' +
  'ttd twd tzs uah ugx usd uyu uzs vnd vuv wst xaf xcd xcg xof xpf yer zar zmw';

/** ISO 4217 codes, lowercase, as they are stored and as Stripe expects them. */
export const CURRENCY_CODES: readonly string[] = Object.freeze(CODES.split(' '));

const CODE_SET = new Set(CURRENCY_CODES);

/** What a store sells in until the merchant chooses. */
export const DEFAULT_CURRENCY = 'usd';

/** A supported code in stored form, or null. Accepts any case. */
export function normalizeCurrency(value: unknown): string | null {
  const code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return CODE_SET.has(code) ? code : null;
}

/**
 * The currency a saved setting stands for; a store that never chose sells in dollars.
 * A code we no longer list stays what it is: reading it as dollars would turn 20 lev
 * into $20, while Stripe simply refuses a currency it has dropped.
 */
export function savedCurrency(value: string | null | undefined): string {
  return value?.toLowerCase() || DEFAULT_CURRENCY;
}

let displayNames: Intl.DisplayNames | null | undefined;

/** English name for a code, or the code itself if ICU has none. */
export function currencyName(code: string): string {
  const upper = code.toUpperCase();
  if (displayNames === undefined) {
    try {
      displayNames = new Intl.DisplayNames(['en'], { type: 'currency' });
    } catch {
      displayNames = null;
    }
  }
  return displayNames?.of(upper) ?? upper;
}

/** Picker options, in code order: "JPY – Japanese Yen". */
export function currencyOptions(): Array<{ code: string; label: string }> {
  return CURRENCY_CODES.map((code) => ({
    code,
    label: `${code.toUpperCase()} – ${currencyName(code)}`,
  }));
}

/** Shown beside the picker: the one regional limit Stripe puts on this list. */
export const UAE_ONLY_NOTE =
  'Card payments in BHD, JOD, KWD, OMR and TND work only if your Stripe account is in the United Arab Emirates.';

/**
 * Roughly how many units buy what one US dollar buys, as a power of ten. Only for
 * amounts we ship in dollars (the demo catalog, the default shipping rates), so a new
 * store shows ¥2,400 rather than ¥24. Never for a price a merchant typed.
 */
const SAMPLE_SCALE: ReadonlyArray<[number, string]> = [
  [10, 'aed bob brl bwp byn cny czk dkk gtq hkd hnl ils lsl mad mdl mop mvr mxn myr nad nok pen pgk pln qar ron sar sbd scr sek sle szl tjs ttd twd zar zmw thb'],
  [100, 'afn all bdt cve djf dop dzd egp etb gmd gyd htg inr isk jmd jpy kes kgs lkr lrd mkd mur mzn nio npr php pkr rsd rub srd try uah uyu vuv xpf yer'],
  [1000, 'amd aoa ars bif cdf clp cop crc huf kmf krw kzt mmk mwk ngn rwf sos tzs ugx xaf xof mga mnt khr'],
  [10_000, 'gnf idr lak pyg std uzs vnd'],
  [100_000, 'lbp'],
];

/** One of our US-dollar sample amounts as a plausible amount in `currency`. */
export function sampleAmount(usdCents: number, currency: string): number {
  const code = currency.toLowerCase();
  const scale = SAMPLE_SCALE.find(([, codes]) => codes.split(' ').includes(code))?.[0] ?? 1;
  return toMinorUnits((usdCents / minorUnitsPerMajor(DEFAULT_CURRENCY)) * scale, code);
}
