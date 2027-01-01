import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { READ, UPDATE } from '../annotations';
import { runInStorefront } from '../storefront';
import { DESIGNS } from '../../../src/features/design/designs';

const DESIGN_IDS = DESIGNS.map((design) => design.id) as [string, ...string[]];

export function registerSettingsTools(server: McpServer, env: Env): void {
  server.registerTool(
    'get_store_settings',
    {
      description:
        'What is set up in the store and what is not: name, currency, home page, features, ' +
        'search, and what only the merchant can change in Admin, such as payments and email. Keys ' +
        'are reported as saved or not, never shown. Start here when helping someone set up a store.',
      inputSchema: z.strictObject({}),
      annotations: READ,
    },
    () => runInStorefront(env, 'get_store_settings', {}),
  );

  server.registerTool(
    'set_store_currency',
    {
      description:
        'Set the store currency to a Stripe-supported ISO 4217 code such as USD, JPY or KWD. ' +
        'The current currency is in get_store_settings. Like Admin, this refuses once products, ' +
        'real orders or open checkouts exist. Prices are never exchange-rate converted. Saved ' +
        'shipping rates keep the number the merchant wrote, so 5.00 USD becomes 5 JPY; check ' +
        'them afterwards with get_shipping.',
      inputSchema: z.strictObject({
        currency: z.string().length(3).describe('Three-letter currency code; uppercase or lowercase'),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'set_store_currency', args),
  );

  server.registerTool(
    'update_store_settings',
    {
      description:
        'Change store settings. Only what you pass changes, and if one value is not allowed ' +
        'nothing is saved. Shoppers see the result straight away. Switching design needs no rebuild. ' +
        'The currency has its own tool; payments, email, bot protection, keys and the admin password ' +
        'can only be set in Admin; shipping has its own tools.',
      inputSchema: z.strictObject({
        store_name: z.string().nullable().optional().describe('null goes back to the default name'),
        time_zone: z.string().optional().describe('IANA name such as Europe/Lisbon, for dates in Admin and in customers’ order history'),
        weight_unit: z
          .enum(['g', 'kg', 'oz', 'lb'])
          .optional()
          .describe('What Admin shows and accepts. These tools always use grams'),
        design: z
          .enum(DESIGN_IDS)
          .optional()
          .describe('The design shoppers see. get_store_settings lists every id, name and description'),
        logo_media_id: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe('med_… public ID from upload_media or list_media; null shows the store name instead'),
        home_page: z
          .string()
          .min(1)
          .optional()
          .describe(
            '"catalog" for the product list, "showcase" for the featured storefront, or the ' +
              'page_… or prod_… public ID to show instead. A page or product must be published or ' +
              'active. A custom home page moves the product list to /products, so link it from a menu',
          ),
        announcement: z
          .string()
          .max(200)
          .nullable()
          .optional()
          .describe('One line shown at the top of every page; null removes it'),
        announcement_link: z
          .string()
          .nullable()
          .optional()
          .describe('Where the announcement leads: a path like /pages/sale or an https:// address'),
        cart_enabled: z.boolean().optional().describe('false removes the cart. Buy now stays unless you switch it off too, and assistants can still order'),
        buy_now_enabled: z.boolean().optional().describe('The one-step purchase button on product pages'),
        discounts_enabled: z
          .boolean()
          .optional()
          .describe('A promo-code field at card checkout. Codes are made in Stripe'),
        tax_enabled: z
          .boolean()
          .optional()
          .describe('Charge tax through Stripe Tax. The merchant must switch that on in Stripe first'),
        accounts_enabled: z.boolean().optional().describe('Let customers sign in by email to see their orders'),
        image_optimize: z.boolean().optional().describe('Shrink new uploads to WebP'),
        image_delivery: z
          .enum(['original', 'cloudflare'])
          .optional()
          .describe('"cloudflare" sends each shopper a size that fits their screen'),
        search_provider: z
          .enum(['keyword', 'semantic'])
          .optional()
          .describe(
            '"semantic" also finds products by meaning. Products added before the switch need ' +
              '"Reindex all products" in Admin → Settings → Search',
          ),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_store_settings', args),
  );
}
