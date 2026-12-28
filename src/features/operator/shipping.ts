import { env } from 'cloudflare:workers';
import { formatMoney } from '../../money';
import { amountProblem } from '../currency/amounts';
import { getStoreSettings } from '../settings/db';
import type { RatePricing } from '../shipping/calculator';
import { CATCH_ALL } from '../shipping/countries';
import { defaultShippingConfig, shippingFor } from '../shipping/effective';
import { saveShipping } from '../shipping/save';
import { countProductsMissingWeight } from '../shipping/sellability';
import {
  buildTimeDocument,
  errorSentences,
  type RuntimeShippingConfig,
  type RuntimeShippingRate,
  type RuntimeShippingZone,
} from '../shipping/settings';
import type { ShippingPricing } from './contract';
import { OperatorError, type Operations } from './operation';

// Nothing here clears the page cache, and neither does Admin → Shipping: only the
// cart, checkout and Admin show shipping, and none of those are cached.

/**
 * Shipping as it stands. Until the first save that is the build-time setup.
 * `document` is null when the saved one is broken, so there is nothing to change.
 */
async function readShipping() {
  const settings = await getStoreSettings(env.DB);
  const { source, issue } = shippingFor(settings);
  const stored = settings.shippingConfig;
  let document: RuntimeShippingConfig | null = null;
  if (stored.status === 'valid') document = stored.config;
  if (stored.status === 'absent') {
    document = buildTimeDocument(defaultShippingConfig(settings.currency), settings.shippingEnabled);
  }
  return {
    document,
    currency: settings.currency,
    source,
    problem: issue
      ? `The ${source === 'admin' ? 'saved' : 'built-in'} shipping setup cannot be used: ` +
        `${issue.reason} Checkout is blocked for physical goods until this is put right in ` +
        'Admin → Shipping.'
      : null,
  };
}

/**
 * Change one thing in the document and save the whole of it, on the revision it was
 * read at, so a save made in between is never overwritten.
 */
async function change(
  edit: (document: RuntimeShippingConfig, currency: string) => void,
): Promise<{ saved: RuntimeShippingConfig; currency: string }> {
  const { document, currency, problem } = await readShipping();
  if (!document) throw new OperatorError(`Nothing was changed. ${problem}`);
  edit(document, currency);

  // The rest of the world has to come last. The others keep their order.
  const zones = [
    ...document.zones.filter((zone) => !zone.countries.includes(CATCH_ALL)),
    ...document.zones.filter((zone) => zone.countries.includes(CATCH_ALL)),
  ];
  const { enabled, packageWeightGrams, revision } = document;
  const saved = await saveShipping(
    env.DB,
    { enabled, packageWeightGrams, zones },
    { revision },
    currency,
  );
  if (saved.ok) return { saved: saved.config, currency };
  if (saved.reason === 'conflict') {
    throw new OperatorError(
      'Someone else changed shipping at the same moment, so nothing was saved. Look again with ' +
        'get_shipping, then retry.',
    );
  }
  if (saved.reason === 'too_large') {
    throw new OperatorError(
      'That is too much shipping setup to store. Remove some zones, countries or weight bands.',
    );
  }
  throw new OperatorError(errorSentences(saved.errors ?? [], zones).join('\n'));
}

/** Names are unique ignoring case, so that is also how they are looked up. */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const list = (names: string[]) => names.map((name) => `"${name}"`).join(', ');

function findZone(document: RuntimeShippingConfig, name: string): RuntimeShippingZone {
  const zone = document.zones.find((z) => same(z.name, name));
  if (zone) return zone;
  throw new OperatorError(
    `No shipping zone is called "${name}". ` +
      (document.zones.length > 0
        ? `The zones are ${list(document.zones.map((z) => z.name))}.`
        : 'There are no zones yet. Add one with create_shipping_zone.'),
  );
}

function findRate(zone: RuntimeShippingZone, label: string): RuntimeShippingRate {
  const rate = zone.rates.find((r) => same(r.label, label));
  if (rate) return rate;
  throw new OperatorError(
    `Zone "${zone.name}" has no rate called "${label}". ` +
      `Its rates are ${list(zone.rates.map((r) => r.label))}.`,
  );
}

const countryCodes = (codes: string[]) => [...new Set(codes.map((c) => c.trim().toUpperCase()))];

const toPricing = (pricing: ShippingPricing): RatePricing =>
  pricing.type === 'weight'
    ? {
        type: 'weight',
        bands: pricing.bands.map((band) => ({
          upToGrams: band.up_to_grams,
          amountCents: band.amount_cents,
        })),
      }
    : { type: pricing.type, amountCents: pricing.amount_cents };

/** The form rounds what a merchant types. Here the exact number is sent, so check it. */
function checkAmount(amount: number | null | undefined, currency: string, field: string): void {
  const problem = amount == null ? null : amountProblem(amount, currency, field);
  if (problem) throw new OperatorError(problem);
}

function checkPricing(pricing: ShippingPricing, currency: string): void {
  const amounts = pricing.type === 'weight' ? pricing.bands : [pricing];
  for (const { amount_cents } of amounts) checkAmount(amount_cents, currency, 'amount_cents');
}

/** The way back, in the shape the tools accept, so it can be changed and sent again. */
const fromPricing = (pricing: RatePricing): ShippingPricing =>
  pricing.type === 'weight'
    ? {
        type: 'weight',
        bands: pricing.bands.map((band) => ({
          up_to_grams: band.upToGrams,
          amount_cents: band.amountCents,
        })),
      }
    : { type: pricing.type, amount_cents: pricing.amountCents };

/** What a rate costs, as people write it: "$5.00", or "up to 500 g: $4.00, no limit: $8.00". */
const priceText = (pricing: RatePricing, currency: string): string =>
  pricing.type === 'weight'
    ? pricing.bands
        .map(({ upToGrams, amountCents }) => {
          const limit = upToGrams === null ? 'no limit' : `up to ${upToGrams} g`;
          return `${limit}: ${formatMoney(amountCents, currency)}`;
        })
        .join(', ')
    : formatMoney(pricing.amountCents, currency);

const describeZone = (zone: RuntimeShippingZone, currency: string) => ({
  name: zone.name,
  countries: zone.countries,
  free_over_cents: zone.freeOverCents,
  free_over: zone.freeOverCents === null ? null : formatMoney(zone.freeOverCents, currency),
  rates: zone.rates.map((rate) => ({
    label: rate.label,
    price: priceText(rate.pricing, currency),
    pricing: fromPricing(rate.pricing),
  })),
});

/** One zone as saved, and whether shoppers are offered it at all. */
const describeSaved = (saved: RuntimeShippingConfig, zoneName: string, currency: string) => ({
  shipping_enabled: saved.enabled,
  zone: describeZone(findZone(saved, zoneName), currency),
});

export const shippingOperations: Operations<
  | 'get_shipping'
  | 'update_shipping'
  | 'create_shipping_zone'
  | 'update_shipping_zone'
  | 'delete_shipping_zone'
  | 'save_shipping_rate'
  | 'delete_shipping_rate'
> = {
  async get_shipping() {
    const [{ document, currency, source, problem }, withoutWeight] = await Promise.all([
      readShipping(),
      countProductsMissingWeight(env.DB),
    ]);
    return {
      data: {
        ...(problem && { problem }),
        source,
        currency,
        // Left out when the saved document is broken: there are no values to trust.
        ...(document && {
          enabled: document.enabled,
          package_weight_grams: document.packageWeightGrams,
          zones: document.zones.map((zone) => describeZone(zone, currency)),
        }),
        products_without_weight: withoutWeight,
      },
    };
  },

  async update_shipping({ enabled, package_weight_grams }) {
    if (enabled === undefined && package_weight_grams === undefined) {
      throw new OperatorError('Pass enabled, package_weight_grams or both.');
    }
    const { saved, currency } = await change((document) => {
      document.enabled = enabled ?? document.enabled;
      document.packageWeightGrams = package_weight_grams ?? document.packageWeightGrams;
    });
    return {
      data: {
        enabled: saved.enabled,
        package_weight_grams: saved.packageWeightGrams,
        zones: saved.zones.map((zone) => describeZone(zone, currency)),
      },
    };
  },

  async create_shipping_zone({ name, countries, rates, free_over_cents }) {
    const { saved, currency } = await change((document, currency) => {
      for (const { pricing } of rates) checkPricing(pricing, currency);
      checkAmount(free_over_cents, currency, 'free_over_cents');
      document.zones.push({
        name: name.trim(),
        countries: countryCodes(countries),
        rates: rates.map((rate) => ({
          label: rate.label.trim(),
          pricing: toPricing(rate.pricing),
        })),
        freeOverCents: free_over_cents ?? null,
      });
    });
    return { data: describeSaved(saved, name, currency) };
  },

  async update_shipping_zone({ name, new_name, countries, free_over_cents }) {
    if (new_name === undefined && countries === undefined && free_over_cents === undefined) {
      throw new OperatorError('Pass new_name, countries or free_over_cents.');
    }
    const { saved, currency } = await change((document, currency) => {
      const zone = findZone(document, name);
      checkAmount(free_over_cents, currency, 'free_over_cents');
      if (new_name !== undefined) zone.name = new_name.trim();
      if (countries !== undefined) zone.countries = countryCodes(countries);
      if (free_over_cents !== undefined) zone.freeOverCents = free_over_cents;
    });
    return { data: describeSaved(saved, new_name ?? name, currency) };
  },

  async delete_shipping_zone({ name }) {
    let deleted: RuntimeShippingZone | undefined;
    const { saved } = await change((document) => {
      const zone = findZone(document, name);
      if (document.enabled && document.zones.length === 1) {
        throw new OperatorError(
          `"${zone.name}" is the only zone, and shipping is on. Turn shipping off first with ` +
            'update_shipping, or add another zone.',
        );
      }
      document.zones = document.zones.filter((z) => z !== zone);
      deleted = zone;
    });
    return {
      data: {
        deleted: deleted?.name,
        countries: deleted?.countries,
        // Who these shoppers fall to now. null means nobody ships to them.
        now_served_by: saved.zones.find((z) => z.countries.includes(CATCH_ALL))?.name ?? null,
      },
    };
  },

  async save_shipping_rate({ zone: zoneName, label, new_label, pricing }) {
    const { saved, currency } = await change((document, currency) => {
      const zone = findZone(document, zoneName);
      checkPricing(pricing, currency);
      const exists = zone.rates.some((r) => same(r.label, label));
      // With a new label, a label that is not there is a typo and not a rate to add.
      if (exists || new_label !== undefined) {
        const rate = findRate(zone, label);
        rate.label = new_label?.trim() ?? rate.label;
        rate.pricing = toPricing(pricing);
      } else {
        zone.rates.push({ label: label.trim(), pricing: toPricing(pricing) });
      }
    });
    return { data: describeSaved(saved, zoneName, currency) };
  },

  async delete_shipping_rate({ zone: zoneName, label }) {
    let deleted: RuntimeShippingRate | undefined;
    const { saved, currency } = await change((document) => {
      const zone = findZone(document, zoneName);
      const rate = findRate(zone, label);
      if (zone.rates.length === 1) {
        throw new OperatorError(
          `"${rate.label}" is the only rate in zone "${zone.name}", and a zone needs one. Add ` +
            'another with save_shipping_rate first, or remove the zone with delete_shipping_zone.',
        );
      }
      zone.rates = zone.rates.filter((r) => r !== rate);
      deleted = rate;
    });
    return { data: { deleted: deleted?.label, ...describeSaved(saved, zoneName, currency) } };
  },
};
