import type { ProductFields } from './db';
import { toMinorUnits } from '../../money';
import { toGrams, type WeightUnit } from '../shipping/weight';

export interface ProductFormOptions {
  /** The store currency, from the server: it decides what the typed price means. */
  currency: string;
  /** Admin's display unit. Storage is always grams. */
  unit?: WeightUnit;
  /**
   * True when at least one enabled zone prices by weight with no flat fallback —
   * i.e. when a missing weight would make this product unsellable. The merchant is
   * told at the field rather than discovering it as lost checkouts.
   */
  requireWeight?: boolean;
}

/**
 * Parse + validate the scalar product form fields. Prices arrive in major units
 * (e.g. dollars) and are stored as integer minor units, scaled by the store
 * currency (×100 for USD, ×1 for JPY). Weight arrives in the store's display unit
 * and is stored as integer grams. The image upload is handled by the endpoint, not
 * here. Returns either the clean fields or a user-facing error.
 */
export function parseProductForm(
  form: FormData,
  options: ProductFormOptions,
): { data: ProductFields } | { error: string } {
  const { currency, unit = 'g', requireWeight = false } = options;

  const name = String(form.get('name') ?? '').trim();
  if (!name) return { error: 'Name is required.' };

  // The form says which currency its price label showed. If the store has switched since,
  // the typed number means something else, so ask instead of storing 19.99 as 20 yen.
  const shown = String(form.get('currency') ?? '').trim().toLowerCase();
  if (shown && shown !== currency) {
    return {
      error: `The store currency changed to ${currency.toUpperCase()}. Check the price and save again.`,
    };
  }

  const price = Number(String(form.get('price') ?? '').trim());
  if (!Number.isFinite(price) || price < 0) {
    return { error: 'Price must be a non-negative number.' };
  }

  const stock = Number(String(form.get('stock') ?? '0').trim());
  if (!Number.isInteger(stock) || stock < 0) {
    return { error: 'Stock must be a non-negative whole number.' };
  }

  const price_cents = toMinorUnits(price, currency);
  const description = String(form.get('description') ?? '').trim() || null;
  // Unchecked checkboxes submit nothing, so absence means inactive.
  const active = form.get('active') != null ? 1 : 0;
  const requires_shipping = form.get('requires_shipping') != null ? 1 : 0;

  const parsedWeight = toGrams(String(form.get('weight') ?? ''), unit);
  let weight_grams: number | null = null;
  if (parsedWeight.status === 'ok') {
    weight_grams = parsedWeight.grams;
  } else if (parsedWeight.status === 'error') {
    return { error: weightFieldError(parsedWeight.reason, unit) };
  }
  if (requireWeight) {
    const error = missingWeightError({ weight_grams, requires_shipping, active });
    if (error) return { error };
  }

  return {
    data: { name, description, price_cents, currency, stock, active, weight_grams, requires_shipping },
  };
}

/**
 * Why a product cannot be sold where a zone has only rates priced by weight, or null.
 * Shared by the Admin form and the MCP tools.
 */
export function missingWeightError(
  product: Pick<ProductFields, 'weight_grams' | 'requires_shipping' | 'active'>,
): string | null {
  if (product.weight_grams !== null || product.requires_shipping !== 1 || product.active !== 1) {
    return null;
  }
  return (
    'This product needs a shipping weight: a shipping zone has only rates priced by weight, ' +
    'so without one it cannot be purchased there.'
  );
}

function weightFieldError(
  reason: 'not_number' | 'negative' | 'precision' | 'over_limit',
  unit: WeightUnit,
): string {
  switch (reason) {
    case 'negative':
      return 'Weight cannot be negative.';
    case 'precision':
      return `Weight has too many decimal places for ${unit}.`;
    case 'over_limit':
      return 'Weight is too heavy for parcel shipping.';
    default:
      return 'Weight must be a number.';
  }
}
