import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  listAllProducts,
  countAllProducts,
  type AdminProduct,
} from '../../../src/features/products/db';
import { getStoreCurrency } from '../../../src/features/currency/store';
import { MAX_WEIGHT_GRAMS } from '../../../src/features/shipping/weight';
import { formatMoney } from '../../../src/money';
import { CREATE, DELETE, READ, UPDATE } from '../annotations';
import { CURRENCY_CHECK, PRICE_UNIT } from '../money';
import { requirePublicId, result } from '../results';
import { runInStorefront } from '../storefront';

/** `currency` is the store's: the row's own column is only a record. */
function adminProductDto(p: AdminProduct, currency: string) {
  return {
    id: requirePublicId(p.public_id, p.id, 'product'),
    slug: p.slug,
    name: p.name,
    description: p.description,
    price_cents: p.price_cents,
    price: formatMoney(p.price_cents, currency),
    currency,
    stock: p.stock,
    active: p.active === 1,
    variant_label: p.variant_label,
    weight_grams: p.weight_grams,
    requires_shipping: p.requires_shipping === 1,
    created_at: p.created_at,
    sold: p.sold,
  };
}

const id = z.string().min(1).describe('prod_… public ID, or a slug');

/** Fields that create and update share. All optional here; create requires two of them. */
const fields = {
  name: z.string().min(1),
  price_cents: z
    .number()
    .int()
    .nonnegative()
    .describe(`Price ${PRICE_UNIT}. A product with variants sells at their prices instead`),
  description: z
    .string()
    .nullable()
    .describe('Plain text or Markdown. Images are ![alt](/images/…) with a path from list_media'),
  stock: z.number().int().nonnegative().describe('How many are left. A product with variants sells their stock instead'),
  currency: z.string().describe(CURRENCY_CHECK),
  active: z.boolean().describe('false hides the product from shoppers and keeps it in the store'),
  slug: z.string().min(1).describe('Web address part'),
  weight_grams: z
    .number()
    .int()
    .nonnegative()
    .max(MAX_WEIGHT_GRAMS)
    .nullable()
    .describe('Packed weight. Needed when a shipping zone has only rates priced by weight; null means unknown'),
  requires_shipping: z.boolean().describe('false for digital goods and services'),
  category_ids: z
    .array(z.string().min(1))
    .max(20)
    .describe('cat_… public IDs or slugs. Replaces the whole set; an empty list removes them all'),
};

export function registerProductTools(server: McpServer, env: Env): void {
  server.registerTool(
    'list_products',
    {
      description:
        'List products (admin view: includes inactive + units sold), one page at a time. ' +
        'Each product id is its prod_… public ID.',
      inputSchema: z.strictObject({
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().nonnegative().default(0),
      }),
      annotations: READ,
    },
    async ({ limit, offset }) => {
      const currency = await getStoreCurrency(env.DB);
      return result({
        products: (await listAllProducts(env.DB, limit, offset)).map((p) => adminProductDto(p, currency)),
        total: await countAllProducts(env.DB),
        limit,
        offset,
      });
    },
  );

  server.registerTool(
    'get_product',
    {
      description:
        'Get one product with its categories, images and variants, hidden or not. Variants are ' +
        'read-only here; they are edited in Admin.',
      inputSchema: z.strictObject({ id }),
      annotations: READ,
    },
    (args) => runInStorefront(env, 'get_product', args),
  );

  server.registerTool(
    'create_product',
    {
      description:
        'Create a product, priced in the store currency. It goes on sale straight away unless ' +
        'active is false. Check that the price returned is the one you meant. Add photos ' +
        'afterwards with add_product_image. Variants such as sizes, and files for digital ' +
        'products, are added in Admin.',
      inputSchema: z.strictObject({
        name: fields.name,
        price_cents: fields.price_cents,
        description: fields.description.optional(),
        stock: fields.stock.optional().describe('How many you have; 0 (sold out) if omitted'),
        currency: fields.currency.optional(),
        active: fields.active.optional(),
        slug: fields.slug.optional().describe('Web address part; made from the name if omitted'),
        weight_grams: fields.weight_grams.optional(),
        requires_shipping: fields.requires_shipping.optional(),
        category_ids: fields.category_ids.optional(),
      }),
      annotations: CREATE,
    },
    (args) => runInStorefront(env, 'create_product', args),
  );

  server.registerTool(
    'update_product',
    {
      description:
        'Change a product. Only the fields you pass change; check that the price returned is the ' +
        'one you meant. To hide it from shoppers without ' +
        'losing it, set active to false; true puts it back.',
      inputSchema: z.strictObject({
        id,
        name: fields.name.optional(),
        price_cents: fields.price_cents.optional(),
        description: fields.description.optional(),
        stock: fields.stock.optional(),
        currency: fields.currency.optional(),
        active: fields.active.optional(),
        slug: fields.slug.optional().describe('Changing it breaks existing links to the product'),
        weight_grams: fields.weight_grams.optional(),
        requires_shipping: fields.requires_shipping.optional(),
        category_ids: fields.category_ids.optional(),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_product', args),
  );

  server.registerTool(
    'delete_product',
    {
      description:
        'Permanently delete one product. Its images stay in the library and past orders keep ' +
        'their details. This cannot be undone. To take a product off sale but keep it, use ' +
        'update_product with active false instead.',
      inputSchema: z.strictObject({ id }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'delete_product', args),
  );
}
