import type { D1Database } from '@cloudflare/workers-types';
import { zonesRequireWeight } from './calculator';
import { countProductsMissingWeight, sampleProductsMissingWeight } from './sellability';
import {
  SHIPPING_SCHEMA_VERSION,
  replaceInvalidShippingConfig,
  saveRuntimeShippingConfig,
  validateShippingDocument,
  type RuntimeShippingConfig,
  type ShippingSaveResult,
} from './settings';

/**
 * Save the whole shipping document. The one place that decides whether it may be
 * saved, so Admin and the MCP tools cannot disagree.
 *
 * `over` is what the caller last saw stored: the revision it read, or the
 * fingerprint of a broken document it means to replace. If something else is
 * stored by now, nothing is written.
 */
export async function saveShipping(
  db: D1Database,
  document: Omit<RuntimeShippingConfig, 'schema' | 'revision'>,
  over: { revision: number } | { fingerprint: string },
  /** The currency the amounts are in. Refused if the store has just changed to another. */
  currency: string,
): Promise<ShippingSaveResult> {
  const errors = validateShippingDocument({
    schema: SHIPPING_SCHEMA_VERSION,
    revision: 0,
    ...document,
  });

  // A weight-only zone plus products without weights would quietly stop those
  // sales. Refuse the save instead of reporting it after the fact.
  if (zonesRequireWeight(document)) {
    const missing = await countProductsMissingWeight(db);
    if (missing > 0) {
      const names = await sampleProductsMissingWeight(db);
      errors.push({
        field: 'document',
        message:
          `${missing} product${missing === 1 ? '' : 's'} (${names.join(', ')}${
            missing > names.length ? ', …' : ''
          }) have no shipping weight and could not be purchased. ` +
          'Set weights or keep a flat rate in every zone.',
      });
    }
  }
  if (errors.length > 0) return { ok: false, reason: 'invalid', errors };

  return 'fingerprint' in over
    ? replaceInvalidShippingConfig(db, over.fingerprint, document, currency)
    : saveRuntimeShippingConfig(db, over.revision, document, currency);
}
