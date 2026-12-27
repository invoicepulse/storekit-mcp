import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { SHIPPING_LIMITS } from '../../../src/features/shipping/settings';
import { MAX_WEIGHT_GRAMS } from '../../../src/features/shipping/weight';
import { CREATE, DELETE, READ, UPDATE } from '../annotations';
import { AMOUNT_UNIT, PRICE_UNIT } from '../money';
import { runInStorefront } from '../storefront';

const CHECK_AMOUNTS = 'Check that the amounts returned are the ones you meant.';

const zoneName = z.string().min(1).describe('Name of the zone, from get_shipping. Case does not matter');
const rateLabel = z.string().min(1).describe('Label of the rate, from get_shipping. Case does not matter');
const newLabel = z.string().min(1).describe('What shoppers see at checkout, such as "Standard (3-5 days)"');
const amount = z.number().int().min(0).max(SHIPPING_LIMITS.amountMinorUnits);
const grams = z.number().int().min(0).max(MAX_WEIGHT_GRAMS);

const countries = z
  .array(z.string().min(1))
  .min(1)
  .describe(
    'ISO two-letter country codes, such as ["US", "CA"] (the UK is "GB"), or just ["*"] for the ' +
      'rest of the world, meaning every country no other zone lists',
  );

const freeOver = z
  .number()
  .int()
  .min(1)
  .max(SHIPPING_LIMITS.amountMinorUnits)
  .nullable()
  .optional();

const pricing = z
  .discriminatedUnion('type', [
    z.strictObject({
      type: z.enum(['flat', 'pickup']),
      amount_cents: amount.describe(`Price per order, ${PRICE_UNIT}. 0 is free`),
    }),
    z.strictObject({
      type: z.literal('weight'),
      bands: z
        .array(
          z.strictObject({
            up_to_grams: grams
              .min(1)
              .nullable()
              .describe('Heaviest order this price covers. null, on the last band only, means no limit'),
            amount_cents: amount.describe(`Price per order, ${PRICE_UNIT}`),
          }),
        )
        .min(1)
        .max(SHIPPING_LIMITS.bandsPerRate)
        .describe('Lightest first. An order heavier than the last band is not offered this rate'),
    }),
  ])
  .describe(
    'flat: one price for any order. weight: the price depends on what the order weighs, ' +
      'packaging included. pickup: the shopper collects the order, and amount_cents is the fee',
  );

export function registerShippingTools(server: McpServer, env: Env): void {
  server.registerTool(
    'get_shipping',
    {
      description:
        'How the store ships: whether shipping is on, and its zones. A zone is a group of ' +
        'countries with its own rates. A shopper is offered the rates of the zone that lists ' +
        'their country, or else those of the "*" zone (the rest of the world). With neither, they ' +
        `cannot order physical goods. ${AMOUNT_UNIT} source is "build-time" while the ` +
        'store still uses the zones it was deployed with, and "admin" once a change has been ' +
        'saved here or in Admin. products_without_weight counts active products that need ' +
        'shipping and have no weight, so rates priced by weight are not offered for them. If ' +
        'problem is set, checkout is blocked for physical goods: tell the merchant.',
      inputSchema: z.strictObject({}),
      annotations: READ,
    },
    () => runInStorefront(env, 'get_shipping', {}),
  );

  server.registerTool(
    'update_shipping',
    {
      description:
        'Turn shipping on or off, or set the packaging weight. Only the fields you pass change. ' +
        'With shipping off, shoppers can still order physical goods, but checkout asks for no ' +
        'address and charges nothing for delivery. Turning it on needs at least one zone. Returns ' +
        'the zones too: with shipping on, their rates are what shoppers pay. The first change saves ' +
        'the built-in rates as the store\'s own, and they then keep their numbers if the currency changes.',
      inputSchema: z.strictObject({
        enabled: z.boolean().optional(),
        package_weight_grams: grams
          .optional()
          .describe('Box and padding, in grams. Added once per order for rates priced by weight'),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_shipping', args),
  );

  server.registerTool(
    'create_shipping_zone',
    {
      description:
        'Add a shipping zone. If shipping is on, shoppers in its countries are offered its rates ' +
        'straight away. A country can be in one zone only. A zone offers at most 5 options at ' +
        'checkout, and free shipping counts as one. If every rate in a zone is priced by weight, ' +
        `every active product that ships needs a weight. ${CHECK_AMOUNTS}`,
      inputSchema: z.strictObject({
        name: z.string().min(1).describe('For the merchant, such as "Europe". Shoppers do not see it'),
        countries,
        rates: z.array(z.strictObject({ label: newLabel, pricing })).min(1),
        free_over_cents: freeOver.describe(
          `Offer free shipping once the items add up to this, ${PRICE_UNIT}. Omit or null for none`,
        ),
      }),
      annotations: CREATE,
    },
    (args) => runInStorefront(env, 'create_shipping_zone', args),
  );

  server.registerTool(
    'update_shipping_zone',
    {
      description:
        'Rename a shipping zone, or change its countries or free-shipping threshold. Only the ' +
        'fields you pass change. Its rates are changed with save_shipping_rate and ' +
        `delete_shipping_rate. ${CHECK_AMOUNTS}`,
      inputSchema: z.strictObject({
        name: zoneName,
        new_name: z.string().min(1).optional(),
        countries: countries
          .optional()
          .describe(
            'Replaces the whole list, so include the countries to keep. ISO two-letter codes, or ' +
              'just ["*"] for the rest of the world',
          ),
        free_over_cents: freeOver.describe(
          `Offer free shipping once the items add up to this, ${PRICE_UNIT}. null switches it off`,
        ),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_shipping_zone', args),
  );

  server.registerTool(
    'delete_shipping_zone',
    {
      description:
        'Permanently delete one shipping zone and its rates. Shoppers in its countries are then ' +
        'offered the rates of the "*" zone, or cannot order physical goods if there is none. ' +
        'Orders already placed keep their shipping details. The last zone can only be deleted ' +
        'while shipping is off. This cannot be undone.',
      inputSchema: z.strictObject({ name: zoneName }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'delete_shipping_zone', args),
  );

  server.registerTool(
    'save_shipping_rate',
    {
      description:
        'Add a rate to a shipping zone, or change the price of the one that already has this ' +
        `label. Shoppers see the label and price at checkout. ${CHECK_AMOUNTS}`,
      inputSchema: z.strictObject({
        zone: zoneName,
        label: newLabel,
        new_label: z.string().min(1).optional().describe('Renames an existing rate'),
        pricing,
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'save_shipping_rate', args),
  );

  server.registerTool(
    'delete_shipping_rate',
    {
      description:
        'Permanently delete one rate from a shipping zone, so shoppers are no longer offered it. ' +
        "The zone's other rates stay, and orders already placed with this one keep it. The only " +
        'rate in a zone cannot be deleted. This cannot be undone.',
      inputSchema: z.strictObject({ zone: zoneName, label: rateLabel }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'delete_shipping_rate', args),
  );
}
