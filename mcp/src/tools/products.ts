import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { D1Database } from '@cloudflare/workers-types';
import { z } from 'zod';
import { CREATE, READ, UPDATE } from '../annotations';
import {
  listAllProducts,
  countAllProducts,
  getProduct,
  getProductByPublicId,
  getProductBySlug,
  createProduct,
  updateProduct,
  type Product,
  type AdminProduct,
  type ProductInput,
} from '../../../src/features/products/db';
import { slugify, uniqueSlug } from '../../../src/features/products/slug';
import { parsePublicId } from '../../../src/features/ids/publicId';
import { requirePublicId, result } from '../results';

function productDto(p: Product) {
  return {
    id: requirePublicId(p.public_id, p.id, 'product'),
    slug: p.slug,
    name: p.name,
    description: p.description,
    price_cents: p.price_cents,
    currency: p.currency,
    stock: p.stock,
    active: p.active === 1,
    variant_label: p.variant_label,
    weight_grams: p.weight_grams,
    requires_shipping: p.requires_shipping === 1,
    created_at: p.created_at,
  };
}

function adminProductDto(p: AdminProduct) {
  return { ...productDto(p), sold: p.sold };
}

/** Resolve a `prod_…` public ID or slug (convenience) to a product row. */
async function resolveProduct(db: D1Database, id: string): Promise<Product | null | 'numeric'> {
  const trimmed = id.trim();
  if (/^\d+$/.test(trimmed)) return 'numeric';
  const publicId = parsePublicId(trimmed, 'product');
  if (publicId) return getProductByPublicId(db, publicId);
  return getProductBySlug(db, trimmed);
}

const NUMERIC_PRODUCT_ERROR =
  'Numeric row IDs are not accepted. Pass the prod_… public ID (or the slug).';

export function registerProductTools(server: McpServer, env: Env): void {
  const db = env.DB;

  server.registerTool(
    'list_products',
    {
      description:
        'List products (admin view: includes inactive + units sold), one page at a time. ' +
        'Each product id is its prod_… public ID.',
      inputSchema: {
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().nonnegative().default(0),
      },
      annotations: READ,
    },
    async ({ limit, offset }) =>
      result({
        products: (await listAllProducts(db, limit, offset)).map(adminProductDto),
        total: await countAllProducts(db),
        limit,
        offset,
      }),
  );

  server.registerTool(
    'get_product',
    {
      description: 'Get one product by its prod_… public ID, or by slug as a convenience.',
      inputSchema: { id: z.string().min(1).describe('prod_… public ID, or a slug') },
      annotations: READ,
    },
    async ({ id }) => {
      const p = await resolveProduct(db, id);
      if (p === 'numeric') return result(NUMERIC_PRODUCT_ERROR);
      return p ? result(productDto(p)) : result(`No product with id ${id}.`);
    },
  );

  server.registerTool(
    'create_product',
    {
      description:
        'Create a product. price_cents is integer cents; slug is auto-generated from the ' +
        'name. Returns the new prod_… public ID and slug.',
      inputSchema: {
        name: z.string().min(1),
        price_cents: z.number().int().nonnegative(),
        description: z.string().optional(),
        stock: z.number().int().nonnegative().default(0),
        currency: z.string().default('usd'),
        active: z.boolean().default(true),
      },
      annotations: CREATE,
    },
    async ({ name, price_cents, description, stock, currency, active }) => {
      const slug = await uniqueSlug(db, slugify(name));
      const input: ProductInput = {
        name,
        slug,
        description: description ?? null,
        price_cents,
        currency,
        image_key: null,
        stock,
        active: active ? 1 : 0,
        // Weight is set in Admin (it needs the store's display unit); a new
        // product starts shippable with an unknown weight, which is harmless
        // until a weight-priced rate exists.
        weight_grams: null,
        requires_shipping: 1,
      };
      const rowId = await createProduct(db, input);
      const created = await getProduct(db, rowId);
      return result({ id: requirePublicId(created?.public_id ?? null, rowId, 'product'), slug });
    },
  );

  server.registerTool(
    'update_product',
    {
      description:
        'Update an existing product by its prod_… public ID (or slug). Only the fields you ' +
        'pass change; the rest are kept.',
      inputSchema: {
        id: z.string().min(1).describe('prod_… public ID, or a slug'),
        name: z.string().min(1).optional(),
        price_cents: z.number().int().nonnegative().optional(),
        description: z.string().nullable().optional(),
        stock: z.number().int().nonnegative().optional(),
        currency: z.string().optional(),
        active: z.boolean().optional(),
      },
      annotations: UPDATE,
    },
    async ({ id, name, price_cents, description, stock, currency, active }) => {
      const cur = await resolveProduct(db, id);
      if (cur === 'numeric') return result(NUMERIC_PRODUCT_ERROR);
      if (!cur) return result(`No product with id ${id}.`);
      const input: ProductInput = {
        name: name ?? cur.name,
        slug: cur.slug,
        description: description !== undefined ? description : cur.description,
        price_cents: price_cents ?? cur.price_cents,
        currency: currency ?? cur.currency,
        image_key: cur.image_key,
        stock: stock ?? cur.stock,
        active: active !== undefined ? (active ? 1 : 0) : cur.active,
        // Not editable here, but must be carried: updateProduct writes every
        // column, so omitting these would silently clear them.
        weight_grams: cur.weight_grams,
        requires_shipping: cur.requires_shipping,
      };
      await updateProduct(db, cur.id, input);
      return result({ id: requirePublicId(cur.public_id, cur.id, 'product'), slug: cur.slug });
    },
  );
}
