import type { D1Database } from '@cloudflare/workers-types';
import type { Order } from '../orders/db';

/**
 * Customers are not a stored entity — minshop is guest-checkout. This is a
 * read-only view derived from the orders table (grouped by email), so there's
 * no extra PII collected beyond what orders already hold.
 */
export interface CustomerSummary {
  email: string;
  orders: number;
  lifetime_cents: number;
  last_order: string;
}

/** Distinct customers (by email) with order count, lifetime value, last order.
 *  Lifetime value covers only orders in `currency`, the store's. */
export async function listCustomers(
  db: D1Database,
  currency: string,
  orderBy = 'lifetime_cents DESC',
  limit = 50,
  offset = 0,
): Promise<CustomerSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT email,
              COUNT(*)                              AS orders,
              COALESCE(SUM(CASE WHEN currency = ?1 THEN amount_total_cents - refunded_cents END), 0) AS lifetime_cents,
              MAX(created_at)                       AS last_order
         FROM orders
        WHERE email IS NOT NULL AND email != ''
        GROUP BY email
        ORDER BY ${orderBy}
        LIMIT ?2 OFFSET ?3`,
    )
    .bind(currency, limit, offset)
    .all<CustomerSummary>();
  return results ?? [];
}

/** Distinct customer count (for the dashboard). */
export async function countCustomers(db: D1Database): Promise<number> {
  const row = await db
    .prepare(
      "SELECT COUNT(DISTINCT email) AS n FROM orders WHERE email IS NOT NULL AND email != ''",
    )
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Aggregate for one customer, used by the detail header independently of its page. */
export async function getCustomerSummary(
  db: D1Database,
  currency: string,
  email: string,
): Promise<CustomerSummary | null> {
  return db
    .prepare(
      `SELECT email,
              COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN currency = ?1 THEN amount_total_cents - refunded_cents END), 0) AS lifetime_cents,
              MAX(created_at) AS last_order
         FROM orders
        WHERE email = ?2
        GROUP BY email`,
    )
    .bind(currency, email)
    .first<CustomerSummary>();
}

/** One page of orders for a customer email, newest first. */
export async function getCustomerOrders(
  db: D1Database,
  email: string,
  limit = 50,
  offset = 0,
): Promise<Order[]> {
  const { results } = await db
    .prepare('SELECT * FROM orders WHERE email = ? ORDER BY created_at DESC LIMIT ? OFFSET ?')
    .bind(email, limit, offset)
    .all<Order>();
  return results ?? [];
}
