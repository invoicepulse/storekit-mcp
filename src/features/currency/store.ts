/**
 * The store's one currency: reading it, and changing it safely.
 *
 * It lives in the `currency` setting. Prices, shipping rates and order totals are bare
 * integers whose meaning depends on it, so it can only change while there are none to
 * misread. No binding imports: the MCP Worker uses this file too.
 */
import type { D1Database } from '@cloudflare/workers-types';
import { toMajorUnits, toMinorUnits, priceStep } from '../../money.ts';
import {
  mapShippingAmounts,
  parseRuntimeShippingConfig,
  serializeRuntimeShippingConfig,
  SHIPPING_CONFIG_KEY,
} from '../shipping/settings.ts';
import { currencyName, normalizeCurrency, savedCurrency } from './currencies.ts';

/** Reads D1 every time and throws if it cannot. A yen store must show an error page
 *  rather than fall back to dollar prices. */
export async function getStoreCurrency(db: D1Database): Promise<string> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = 'currency'")
    .first<{ value: string }>();
  return savedCurrency(row?.value);
}

/** What stops the currency from changing. */
export interface CurrencyLock {
  products: boolean;
  orders: boolean;
  /** A shopper is paying, so an order in the old currency may still arrive. */
  checkouts: boolean;
}

// Demo orders and checkouts move no money, and any visitor can place one, so they do not
// lock. IS NOT, because an old order may have no payment method.
const REAL_ORDER = "SELECT 1 FROM orders WHERE payment_method IS NOT 'demo'";
// Expiry counts, not only status: nothing sweeps a card checkout whose expiry webhook
// never came, and that row must not lock the currency forever.
const OPEN_CHECKOUT = `SELECT 1 FROM checkout_reservations
  WHERE payment_method <> 'demo'
    AND (status = 'payment_pending' OR (status = 'active' AND expires_at > datetime('now')))`;

/** Null when the currency can still change. */
export async function currencyLock(db: D1Database): Promise<CurrencyLock | null> {
  const row = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM products) AS products,
              EXISTS (${REAL_ORDER}) AS orders,
              EXISTS (${OPEN_CHECKOUT}) AS checkouts`,
    )
    .first<{ products: number; orders: number; checkouts: number }>();
  const lock = {
    products: row?.products === 1,
    orders: row?.orders === 1,
    checkouts: row?.checkouts === 1,
  };
  return lock.products || lock.orders || lock.checkouts ? lock : null;
}

/** Why the currency is locked, and what the merchant can do about it. */
export function currencyLockMessage(lock: CurrencyLock, currency: string): string {
  const name = `${currencyName(currency)} (${currency.toUpperCase()})`;
  if (lock.orders) {
    return `This store has taken orders in ${name}, so its currency can no longer change.`;
  }
  if (lock.products) {
    return `This store has products priced in ${name}. To change the currency, delete every product first.`;
  }
  return `A shopper is still paying in ${name}. If that checkout expires unpaid, you can change the currency. Once it is paid, you no longer can.`;
}

export type SetCurrencyResult =
  | { ok: true; currency: string; changed: boolean }
  | { ok: false; reason: 'unsupported' | 'locked' | 'conflict'; message: string };

/**
 * Change the store's currency, unless something is already priced in the old one.
 *
 * The guard and the write are one statement, so a product or order created at the same
 * moment cannot slip between them. Saved shipping rates keep the number the merchant
 * typed (5.00 stays 5.00), so their stored integers are rescaled in the same transaction.
 */
export async function setStoreCurrency(db: D1Database, value: unknown): Promise<SetCurrencyResult> {
  const next = normalizeCurrency(value);
  if (!next) {
    return { ok: false, reason: 'unsupported', message: 'Choose a currency from the list.' };
  }
  // One read for both. Read apart, a second save could pair the old currency with rates
  // the first had already converted, and convert them again.
  const { results } = await db
    .prepare("SELECT key, value FROM settings WHERE key IN ('currency', ?)")
    .bind(SHIPPING_CONFIG_KEY)
    .all<{ key: string; value: string }>();
  const saved = new Map((results ?? []).map((row) => [row.key, row.value]));
  const current = savedCurrency(saved.get('currency'));
  if (next === current) return { ok: true, currency: next, changed: false };

  const oldShipping = saved.get(SHIPPING_CONFIG_KEY) ?? '';
  const parsed = parseRuntimeShippingConfig(oldShipping);
  const newShipping =
    parsed.status === 'valid'
      ? serializeRuntimeShippingConfig({
          ...mapShippingAmounts(parsed.config, (amount) => keepNumber(amount, current, next)),
          revision: parsed.config.revision + 1,
        })
      : oldShipping;

  const [changed] = await db.batch<{ value: string }>([
    db
      .prepare(
        `INSERT INTO settings (key, value)
         SELECT 'currency', ?1
          WHERE NOT EXISTS (SELECT 1 FROM products)
            AND NOT EXISTS (${REAL_ORDER})
            AND NOT EXISTS (${OPEN_CHECKOUT})
            AND COALESCE((SELECT value FROM settings WHERE key = ?2), '') = ?3
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
         RETURNING value`,
      )
      .bind(next, SHIPPING_CONFIG_KEY, oldShipping),
    db
      .prepare(
        `UPDATE settings SET value = ?1, updated_at = datetime('now')
          WHERE key = ?2 AND value = ?3
            AND EXISTS (SELECT 1 FROM settings WHERE key = 'currency' AND value = ?4)`,
      )
      .bind(newShipping, SHIPPING_CONFIG_KEY, oldShipping, next),
  ]);
  if (changed?.results?.[0]) return { ok: true, currency: next, changed: true };

  const lock = await currencyLock(db);
  return lock
    ? { ok: false, reason: 'locked', message: currencyLockMessage(lock, current) }
    : {
        ok: false,
        reason: 'conflict',
        message: 'Shipping settings changed at the same time. Try again.',
      };
}

/** The same number in another currency: 5.00 USD → 5 JPY. A positive amount stays
 *  positive, since a free-shipping threshold of zero would not be valid. */
function keepNumber(minor: number, from: string, to: string): number {
  const converted = toMinorUnits(toMajorUnits(minor, from), to);
  return minor > 0 ? Math.max(converted, priceStep(to)) : converted;
}
