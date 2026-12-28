import type { D1Database } from '@cloudflare/workers-types';
import { purgeStockProductCache } from '../cache/purge.ts';
import { getPendingByPublicId } from '../payments/lightning/pending.ts';
import {
  expireSelfRenderedReservation,
  getReservationStatusSnapshot,
} from './reservations.ts';

/**
 * Resolve an unsettled guest checkout for either HTML or JSON. Self-rendered
 * expiry is locally authoritative, so both presentations release an abandoned
 * hold before deciding whether the checkout is payable. Hosted rails are not
 * expired from the local clock; a delayed provider webhook may still settle them.
 */
export async function resolveCheckoutState(db: D1Database, orderPublicId: string) {
  await expireSelfRenderedReservation(db, orderPublicId, purgeStockProductCache);
  const reservation = await getReservationStatusSnapshot(db, orderPublicId);
  const pending = await getPendingByPublicId(db, orderPublicId);
  const expired =
    ['expired', 'failed', 'released'].includes(reservation?.status ?? '') ||
    pending?.status === 'expired' ||
    (pending?.expires_at != null && Date.parse(pending.expires_at) <= Date.now());
  return { reservation, pending, expired };
}
