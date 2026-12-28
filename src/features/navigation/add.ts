import type { D1Database } from '@cloudflare/workers-types';
import { getCategoryByPublicId } from '../categories/db';
import { parsePublicId } from '../ids/publicId';
import { getPageByPublicId } from '../pages/db';
import { getProductByPublicId } from '../products/db';
import {
  addMenuItem,
  isSingleton,
  MENU_CAPS,
  normalizeLabel,
  type MenuLocation,
  type MenuTargetType,
} from './db';

/**
 * Resolve a submitted target public ID (page_/prod_/cat_) to the internal row
 * id. Resolution happens once, here at the boundary; the guarded insert keeps
 * re-checking availability with integer ids. Numeric ids are never accepted.
 */
async function resolveTargetId(
  db: D1Database,
  targetType: MenuTargetType,
  raw: unknown,
): Promise<number | null> {
  if (targetType === 'page') {
    const publicId = parsePublicId(raw, 'page');
    return publicId ? ((await getPageByPublicId(db, publicId))?.id ?? null) : null;
  }
  if (targetType === 'product') {
    const publicId = parsePublicId(raw, 'product');
    return publicId ? ((await getProductByPublicId(db, publicId))?.id ?? null) : null;
  }
  if (targetType === 'category') {
    const publicId = parsePublicId(raw, 'category');
    return publicId ? ((await getCategoryByPublicId(db, publicId))?.id ?? null) : null;
  }
  return null;
}

/**
 * Add a link to the end of a menu. The one place that decides what may go in a
 * menu, so Admin and the MCP tools cannot disagree.
 */
export async function addToMenu(
  db: D1Database,
  link: {
    location: MenuLocation;
    targetType: MenuTargetType;
    /** page_/prod_/cat_ public ID. Ignored for Home and Catalog, which have no target. */
    targetPublicId: unknown;
    label: unknown;
  },
): Promise<{ id: number } | { error: string }> {
  const { location, targetType } = link;

  // Singletons carry no target; the rest submit a public ID that must resolve.
  let targetId: number | null = null;
  if (!isSingleton(targetType)) {
    targetId = await resolveTargetId(db, targetType, link.targetPublicId);
    if (targetId === null) return { error: 'Choose a target first.' };
  }

  const result = await addMenuItem(db, {
    location,
    targetType,
    targetId,
    label: normalizeLabel(link.label),
  });
  if (result.ok) return { id: result.id };

  switch (result.reason) {
    case 'full':
      return { error: `The ${location} menu is full (${MENU_CAPS[location]} items). Remove one first.` };
    case 'duplicate':
      return { error: `${targetType === 'home' ? 'Home' : 'Catalog'} is already in the ${location} menu.` };
    case 'unavailable':
      return { error: 'That page, product, or category is no longer available.' };
  }
}
