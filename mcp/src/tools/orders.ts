import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getStoreCurrency } from '../../../src/features/currency/store';
import { formatMoney } from '../../../src/money';
import { READ, UPDATE } from '../annotations';
import { AMOUNT_UNIT } from '../money';
import {
  listOrders,
  countOrders,
  getOrderByPublicId,
  orderStats,
  dailyOrderTotals,
  listOrderItems,
  type Order,
  type OrderItem,
  type ShippingAddress,
} from '../../../src/features/orders/db';
import { listRefunds, type Refund } from '../../../src/features/refunds/db';
import { parseOrderOrLegacyPublicId, publicIdToken } from '../../../src/features/ids/publicId';
import { requirePublicId, result } from '../results';
import { runInStorefront } from '../storefront';

/**
 * The displayed order reference: the token portion of `ord_<token>`. Legacy
 * orders (pre-prefix hex32/UUID public IDs) show the public ID itself.
 */
function orderReference(publicId: string): string {
  return publicIdToken(publicId, 'order') ?? publicId;
}

function orderDto(o: Order) {
  const id = requirePublicId(o.public_id, o.id, 'order');
  let shipAddress: ShippingAddress | null = null;
  if (o.ship_address) {
    try {
      shipAddress = JSON.parse(o.ship_address) as ShippingAddress;
    } catch {
      shipAddress = null;
    }
  }
  return {
    id,
    reference: orderReference(id),
    email: o.email,
    amount_total_cents: o.amount_total_cents,
    amount_total: formatMoney(o.amount_total_cents, o.currency),
    shipping_cents: o.shipping_cents,
    shipping: formatMoney(o.shipping_cents, o.currency),
    shipping_label: o.shipping_label,
    discount_cents: o.discount_cents,
    discount: formatMoney(o.discount_cents, o.currency),
    tax_cents: o.tax_cents,
    tax: formatMoney(o.tax_cents, o.currency),
    currency: o.currency,
    status: o.status,
    payment_method: o.payment_method,
    provider_refunded_cents: o.provider_refunded_cents,
    external_refunded_cents: o.external_refunded_cents,
    refunded_cents: o.refunded_cents,
    refunded: formatMoney(o.refunded_cents, o.currency),
    refund_review_reason: o.refund_review_reason,
    fulfillment_status: o.fulfillment_status,
    tracking_carrier: o.tracking_carrier,
    tracking_number: o.tracking_number,
    fulfilled_at: o.fulfilled_at,
    ship_address: shipAddress,
    created_at: o.created_at,
  };
}

function orderItemDto(i: OrderItem, currency: string) {
  return {
    name: i.name,
    quantity: i.quantity,
    price_cents: i.price_cents,
    price: formatMoney(i.price_cents, currency),
  };
}

function refundDto(r: Refund, currency: string) {
  return {
    id: r.public_id, // preserved legacy UUID or rfnd_… — never the row ID
    amount_cents: r.amount_cents,
    amount: formatMoney(r.amount_cents, currency),
    status: r.status,
    kind: r.kind,
    reason: r.reason,
    note: r.note,
    created_at: r.created_at,
  };
}

const NUMERIC_ORDER_ERROR =
  'Numeric row IDs are not accepted. Pass the ord_… public ID (or a legacy order public ID).';

export function registerOrderTools(server: McpServer, env: Env): void {
  const db = env.DB;

  server.registerTool(
    'list_orders',
    {
      description:
        'List orders, newest first, one page at a time. Each order id is its ord_… public ID ' +
        '(or a preserved legacy public ID); reference is the customer-facing order reference. ' +
        AMOUNT_UNIT,
      inputSchema: z.strictObject({
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().nonnegative().default(0),
      }),
      annotations: READ,
    },
    async ({ limit, offset }) =>
      result({
        orders: (await listOrders(db, limit, 'created_at DESC', offset)).map(orderDto),
        total: await countOrders(db),
        limit,
        offset,
      }),
  );

  server.registerTool(
    'get_order',
    {
      description:
        'Get an order plus its line items and refund history, by its ord_… public ID (legacy ' +
        'public IDs are also accepted). Refunds are read-only: order.provider_refunded_cents ' +
        'is the total the payment provider confirmed and order.external_refunded_cents is ' +
        'what was recorded by hand; order.refunded_cents is their sum, capped at the order ' +
        'total. Each refund amount_cents is a delta, not a running total, and is negative ' +
        `for a correction. ${AMOUNT_UNIT}`,
      inputSchema: z.strictObject({ id: z.string().min(1).describe('ord_… public ID (or legacy public ID)') }),
      annotations: READ,
    },
    async ({ id }) => {
      if (/^\d+$/.test(id.trim())) return result(NUMERIC_ORDER_ERROR);
      const publicId = parseOrderOrLegacyPublicId(id, 'order');
      if (!publicId) return result(`Invalid order id ${id} — expected an ord_… public ID.`);
      const order = await getOrderByPublicId(db, publicId);
      if (!order) return result(`No order with id ${id}.`);
      return result({
        order: orderDto(order),
        items: (await listOrderItems(db, order.id)).map((i) => orderItemDto(i, order.currency)),
        refunds: (await listRefunds(db, order.id)).map((r) => refundDto(r, order.currency)),
      });
    },
  );

  server.registerTool(
    'order_stats',
    {
      description:
        'Store totals: number of orders, net revenue and refunds. The money covers only ' +
        'orders paid in the store currency.',
      inputSchema: z.strictObject({}),
      annotations: READ,
    },
    async () => {
      const currency = await getStoreCurrency(db);
      const stats = await orderStats(db, currency);
      return result({
        ...stats,
        currency,
        revenue: formatMoney(stats.revenue_cents, currency),
        refunded: formatMoney(stats.refunded_cents, currency),
      });
    },
  );

  server.registerTool(
    'daily_totals',
    {
      description:
        'Orders + net revenue per day for the last N days (UTC). The money covers only ' +
        'orders paid in the store currency.',
      inputSchema: z.strictObject({ days: z.number().int().min(1).max(90).default(14) }),
      annotations: READ,
    },
    async ({ days }) => {
      const currency = await getStoreCurrency(db);
      const totals = await dailyOrderTotals(db, days, currency);
      return result({
        currency,
        days: totals.map((day) => ({ ...day, total: formatMoney(day.total_cents, currency) })),
      });
    },
  );

  server.registerTool(
    'fulfill_order',
    {
      description:
        'Mark an order fulfilled (shipped) by its ord_… public ID (legacy public IDs are ' +
        'also accepted), with optional carrier + tracking number. The customer is emailed that ' +
        'it is on its way, once per order. customer_email says what happened: sent; sent_before, ' +
        'so a tracking number added now was saved but not emailed; queued, to be tried again; or ' +
        'not_sent, because email is off in Admin or was when the order first shipped, the order ' +
        'has no address, it is a demo order, or sending failed too often. Refused while a ' +
        'shipping label for the order is being bought.',
      inputSchema: z.strictObject({
        id: z.string().min(1).describe('ord_… public ID (or legacy public ID)'),
        carrier: z.string().optional(),
        tracking_number: z.string().optional(),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'fulfill_order', args),
  );
}
