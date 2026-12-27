import type { D1Database } from '@cloudflare/workers-types';
import { deliverOrderNotifications } from '../email/outbox';
import { queueNotification } from '../email/outboxStore';
import { fulfillOrder } from './db';

/**
 * Mark an order shipped by hand and tell the customer. Shared by Admin and the MCP
 * tools; buying a label has its own path.
 */
export async function shipOrder(
  db: D1Database,
  orderId: number,
  tracking: { carrier: string | null; trackingNumber: string | null },
  /** The store's address, for the link in the email. Without one the sweep sends it later. */
  origin: string | null,
): Promise<{ shipped: true } | { error: string }> {
  if (!(await fulfillOrder(db, orderId, tracking.carrier, tracking.trackingNumber))) {
    return {
      error:
        'This order has a label purchase in progress or awaiting reconciliation — finish or discard that first.',
    };
  }

  // Durable shipped notice: queue + attempt now; a failed send is retried by
  // the outbox sweep instead of vanishing into a log line. Demo orders and
  // orders without an email are marked skipped by the deliverer itself.
  await queueNotification(db, orderId, 'order-shipped');
  if (origin) {
    try {
      await deliverOrderNotifications(db, orderId, origin);
    } catch (err) {
      console.error('Shipped-notification delivery failed:', err);
    }
  }
  return { shipped: true };
}
