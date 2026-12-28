import type { D1Database } from '@cloudflare/workers-types';
import { deliverOrderNotifications } from '../email/outbox';
import { notificationState, queueNotification } from '../email/outboxStore';
import { fulfillOrder, getOrder } from './db';

/**
 * What became of the email that says the order is on its way. An order gets one, so
 * shipping it again to add a tracking number sends nothing. `queued` is tried again later.
 */
export type ShippedEmail = 'sent' | 'sent_before' | 'queued' | 'not_sent';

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
): Promise<{ email: ShippedEmail } | { error: string }> {
  if (!(await fulfillOrder(db, orderId, tracking.carrier, tracking.trackingNumber))) {
    const order = await getOrder(db, orderId);
    if (order?.status !== 'paid') {
      return { error: 'This order is unpaid or fully refunded, so it cannot be fulfilled.' };
    }
    return {
      error:
        'This order has a label purchase in progress or awaiting reconciliation — finish or discard that first.',
    };
  }

  // Durable shipped notice: queue + attempt now; a failed send is retried by
  // the outbox sweep instead of vanishing into a log line. Demo orders and
  // orders without an email are marked skipped by the deliverer itself.
  const before = await notificationState(db, orderId, 'order-shipped');
  await queueNotification(db, orderId, 'order-shipped');
  if (origin) {
    try {
      await deliverOrderNotifications(db, orderId, origin);
    } catch (err) {
      console.error('Shipped-notification delivery failed:', err);
    }
  }
  if (before === 'sent') return { email: 'sent_before' };
  const after = await notificationState(db, orderId, 'order-shipped');
  if (after === 'sent') return { email: 'sent' };
  return { email: after === 'pending' || after === 'processing' ? 'queued' : 'not_sent' };
}
