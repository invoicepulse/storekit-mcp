import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { CREATE, READ } from '../annotations';
import { AMOUNT_UNIT } from '../money';
import { result } from '../results';

/**
 * Buyer tools proxy the storefront's PUBLIC JSON API rather than querying D1.
 * That is deliberate: checkout needs reservations, provider adapters, and the
 * secret vault, none of which this Worker has — and routing every buyer tool
 * through the public API bounds the tier's blast radius by construction. A
 * buyer tool cannot leak admin data because it can only reach public URLs.
 */
export function registerShopTools(server: McpServer, env: Env): void {
  const storefront = async (path: string, init?: RequestInit): Promise<unknown> => {
    const base = env.STOREFRONT_URL?.replace(/\/+$/, '');
    if (!base) throw new Error('STOREFRONT_URL is not configured for this Worker.');
    const response = await fetch(`${base}${path}`, init);
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      return { error: `Storefront returned ${response.status}`, body: text.slice(0, 500) };
    }
  };

  server.registerTool(
    'browse_products',
    {
      description:
        'Search or list products a shopper can buy. Active, in-stock-aware public ' +
        'catalog with prod_… public IDs, prices, and absolute URLs.',
      inputSchema: {
        q: z.string().optional().describe('Search query; omit to list'),
        limit: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional(),
      },
      annotations: READ,
    },
    async ({ q, limit, offset }) => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (limit != null) params.set('limit', String(limit));
      if (offset != null) params.set('offset', String(offset));
      const qs = params.toString();
      return result(await storefront(`/api/products${qs ? `?${qs}` : ''}`));
    },
  );

  server.registerTool(
    'get_product_details',
    {
      description: 'Full public detail for one product, by its storefront slug.',
      inputSchema: { slug: z.string().min(1).describe('Product slug from browse_products') },
      annotations: READ,
    },
    async ({ slug }) =>
      result(await storefront(`/api/products/${encodeURIComponent(slug)}`)),
  );

  server.registerTool(
    'payment_methods',
    {
      description: 'Which payment rails this store accepts, and its default.',
      inputSchema: {},
      annotations: READ,
    },
    async () => result(await storefront('/api/checkout')),
  );

  server.registerTool(
    'create_checkout',
    {
      description:
        'Start a purchase. Returns checkout_url, order_status_url, and — on the ' +
        'lightning rail — a payable BOLT11 invoice an agent can settle with no human. ' +
        `Poll order_status_url until it reports paid. ${AMOUNT_UNIT}`,
      inputSchema: {
        items: z
          .array(
            z.object({
              product_id: z.string().optional().describe('prod_… public ID'),
              slug: z.string().optional(),
              variant_id: z.string().optional().describe('var_… public ID'),
              quantity: z.number().int().min(1).default(1),
            }),
          )
          .min(1),
        method: z.string().optional().describe('One of payment_methods; omit for the default'),
        discount_code: z.string().optional(),
        ship_to: z.record(z.string(), z.string()).optional().describe('Required for physical goods'),
      },
      annotations: CREATE,
    },
    async (args) =>
      result(
        await storefront('/api/checkout', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(args),
        }),
      ),
  );

  server.registerTool(
    'check_order_status',
    {
      description:
        'Poll a checkout using the order_status_url token from create_checkout. ' +
        'Reports confirming/paid/refunded and any download URLs for digital goods.',
      inputSchema: { token: z.string().min(1).describe('The otk_… token from order_status_url') },
      annotations: READ,
    },
    async ({ token }) =>
      result(await storefront(`/order/${encodeURIComponent(token)}/status`)),
  );
}
