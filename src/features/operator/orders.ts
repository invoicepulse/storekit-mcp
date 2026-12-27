import { env } from 'cloudflare:workers';
import { getEmailProvider } from '../email';
import { shouldSendCustomerOrderEmail } from '../email/orderPolicy';
import { parseOrderOrLegacyPublicId, publicIdToken } from '../ids/publicId';
import { getOrderByPublicId } from '../orders/db';
import { shipOrder } from '../orders/ship';
import { getSetting } from '../settings/db';
import { OperatorError, saved, type Operations } from './operation';

export const ordersOperations: Operations<'fulfill_order'> = {
  async fulfill_order({ id, carrier, tracking_number }) {
    if (/^\d+$/.test(id.trim())) {
      throw new OperatorError(
        'Numeric row IDs are not accepted. Pass the ord_… public ID (or a legacy order public ID).',
      );
    }
    const publicId = parseOrderOrLegacyPublicId(id, 'order');
    const order = publicId ? await getOrderByPublicId(env.DB, publicId) : null;
    if (!publicId || !order) throw new OperatorError(`No order with id ${id}.`);

    const { email } = saved(
      await shipOrder(
        env.DB,
        order.id,
        { carrier: carrier?.trim() || null, trackingNumber: tracking_number?.trim() || null },
        // The address shoppers really used. A wrong one would email a dead link.
        await getSetting(env.DB, 'store_url'),
      ),
    );
    const willEmail =
      !!order.email &&
      shouldSendCustomerOrderEmail(order.payment_method) &&
      (await getEmailProvider()) !== null;
    return {
      data: {
        fulfilled: publicId,
        reference: publicIdToken(publicId, 'order') ?? publicId,
        // A notice for an order that is never emailed waits in the queue too, to be skipped.
        customer_email: email === 'queued' && !willEmail ? 'not_sent' : email,
      },
    };
  },
};
