import { env } from 'cloudflare:workers';
import type { D1Database } from '@cloudflare/workers-types';
import { getConfig } from '../../config';
import { getEmailProvider } from '../email';
import { isDesignId } from '../design/designs';
import { parsePublicId } from '../ids/publicId';
import { getPageByPublicId } from '../pages/db';
import { getProductByPublicId } from '../products/db';
import { onDemandImageDeliveryAvailable } from '../products/image';
import { getSecret } from '../secrets/store';
import { isWeightUnit } from '../shipping/weight';
import { semanticSearchAvailable } from './availability';
import { runtimeCapabilities } from './capabilities';
import type { SettingChange } from './db';
import { homeTargetIsValid } from './home';
import { normalizeTimeZone } from './timeZone';

/**
 * The rules for each store setting, shared by Admin → Settings and the MCP tools.
 *
 * Each function checks one choice and returns what to store, without storing it.
 * So a caller changing several can check them all before saving any.
 */
export type SettingCheck = { changes: SettingChange[] } | { error: string };

/** Longer announcements are cut, because the bar is one line. */
export const MAX_ANNOUNCEMENT = 200;

const store = (...changes: SettingChange[]): SettingCheck => ({ changes });

/** Blank goes back to the STORE_NAME default. */
export const storeName = (name: string): SettingCheck => store(['store_name', name.trim()]);

export function timeZone(value: string): SettingCheck {
  const zone = normalizeTimeZone(value);
  return zone
    ? store(['time_zone', zone])
    : { error: 'Enter a valid IANA time zone, such as UTC or America/New_York.' };
}

/**
 * Display and input preference only: stored weights stay in grams, so changing the
 * unit never rewrites a single product row — forms simply re-render converted.
 * Grams are stored like any other choice, because without a row a store in a US
 * time zone shows pounds.
 */
export const weightUnit = (unit: string): SettingCheck =>
  store(['weight_unit', isWeightUnit(unit) ? unit : '']);

/** Store every explicit choice, even today's default, so a later default cannot restyle it. */
export function design(value: unknown): SettingCheck {
  return isDesignId(value) ? store(['design', value]) : { error: 'Choose one of the listed designs.' };
}

/**
 * `choice` is '' for the product list, 'showcase' for the featured storefront, or
 * `page:page_…` / `product:prod_…`. Page and product choices are stored with the
 * row id, so renaming one cannot break it.
 */
export async function homePage(db: D1Database, choice: string): Promise<SettingCheck> {
  let stored: string | null = null;
  if (choice === '') {
    stored = '';
  } else if (choice === 'showcase') {
    stored = 'showcase';
  } else if (choice.startsWith('page:')) {
    const pid = parsePublicId(choice.slice('page:'.length), 'page');
    const page = pid ? await getPageByPublicId(db, pid) : null;
    if (page) stored = `page:${page.id}`;
  } else if (choice.startsWith('product:')) {
    const pid = parsePublicId(choice.slice('product:'.length), 'product');
    const product = pid ? await getProductByPublicId(db, pid) : null;
    if (product) stored = `product:${product.id}`;
  }
  // Draft pages and inactive products are not valid targets — the same rule the
  // storefront resolves by, so the setting cannot point somewhere that would
  // silently fall back.
  return stored !== null && (await homeTargetIsValid(db, stored))
    ? store(['home_page', stored])
    : { error: 'Choose a published page or an active product.' };
}

/**
 * The message doubles as the on/off switch: empty deletes the row, so there's no
 * enabled flag to drift out of sync.
 */
export function announcement(text: string, link: string): SettingCheck {
  const message = text.trim().slice(0, MAX_ANNOUNCEMENT);
  const href = link.trim();
  // The link is rendered into an <a>, so only allow a same-site path or an http(s)
  // URL — never a javascript:/data: scheme, even from an admin.
  const safe =
    !href || (href.startsWith('/') && !href.startsWith('//')) || /^https?:\/\//i.test(href);
  return safe
    ? store(['announcement', message], ['announcement_href', message ? href : ''])
    : { error: 'The announcement link must be a path like /sale or an http(s) URL.' };
}

export const FEATURES = [
  'cart_enabled',
  'buy_now_enabled',
  'discounts_enabled',
  'tax_enabled',
  'accounts_enabled',
  'image_optimize',
] as const;
export type Feature = (typeof FEATURES)[number];

/** Switch a feature. Turning one off is always allowed. */
export async function feature(db: D1Database, key: Feature, on: boolean): Promise<SettingCheck> {
  // These two default ON, so on is stored by having no row.
  if (key === 'cart_enabled' || key === 'buy_now_enabled') return store([key, on ? '' : '0']);

  if (on) {
    const error = await missingPrerequisite(db, key);
    if (error) return { error };
  }
  // These default OFF, so store an explicit '1'/'0' (absent = inherit config).
  return store([key, on ? '1' : '0']);
}

async function missingPrerequisite(db: D1Database, key: Feature): Promise<string | null> {
  if (key === 'discounts_enabled' || key === 'tax_enabled') {
    const ready =
      (await getSecret(db, 'stripe_secret_key')) && (await getSecret(db, 'stripe_webhook_secret'));
    return ready ? null : 'Configure Stripe before enabling this Stripe-only feature.';
  }
  if (key === 'accounts_enabled') {
    if (!env.AUTH_SECRET) return 'Set AUTH_SECRET before enabling customer accounts.';
    if (!(await getEmailProvider())) {
      return 'Enable and configure email before enabling customer accounts.';
    }
  }
  if (key === 'image_optimize' && !env.IMAGES) {
    return 'Add the IMAGES binding and redeploy before enabling image optimization.';
  }
  return null;
}

export function imageDelivery(delivery: string): SettingCheck {
  if (delivery === 'original') return store(['image_delivery', '']);
  if (delivery !== 'cloudflare') return { error: 'Choose a valid image delivery method.' };
  return onDemandImageDeliveryAvailable(getConfig().images.baseUrl)
    ? store(['image_delivery', 'cloudflare'])
    : {
        error:
          'Connect an HTTPS R2 custom domain and set IMAGE_BASE_URL before enabling on-demand images.',
      };
}

/**
 * 'vector' needs the AI + VECTORIZE bindings; the search dispatcher falls back to
 * keyword (FTS5) at query time if they are absent.
 */
export function searchProvider(provider: string): SettingCheck {
  if (provider === 'vector' && !semanticSearchAvailable(runtimeCapabilities())) {
    return { error: 'Add the AI and VECTORIZE bindings before enabling semantic search.' };
  }
  return provider === 'fts' || provider === 'vector'
    ? store(['search_provider', provider])
    : store();
}
