import type { D1Database } from '@cloudflare/workers-types';
import {
  createCategory,
  descendantIds,
  getCategoryByPublicId,
  updateCategory,
  type Category,
} from './db';
import { uniqueCategorySlug } from './slug';

/**
 * Create a category, or update `existing`. The one place that decides what a valid
 * category is, so Admin and the MCP tools cannot disagree.
 */
export async function saveCategory(
  db: D1Database,
  fields: {
    name: string;
    /** Blank derives one from the name. */
    slug: string;
    /** cat_ public ID, or null for top level. */
    parentPublicId: string | null;
  },
  existing?: Category,
): Promise<{ id: number } | { error: string }> {
  const name = fields.name.trim();
  if (!name) return { error: 'Name is required.' };

  // Relationship writes stay integer internally, so the public ID is resolved here.
  let parentId: number | null = null;
  if (fields.parentPublicId) {
    const parent = await getCategoryByPublicId(db, fields.parentPublicId);
    if (!parent) return { error: 'That parent category no longer exists.' };
    parentId = parent.id;
  }

  // Cycle guard: a category can't be its own ancestor.
  if (existing && parentId !== null && (await descendantIds(db, existing.id)).includes(parentId)) {
    return { error: 'A category cannot be moved under itself or one of its sub-categories.' };
  }

  const slug = await uniqueCategorySlug(db, fields.slug.trim() || name, existing?.id);
  const row = { name, slug, parent_id: parentId };
  if (!existing) return { id: await createCategory(db, row) };
  await updateCategory(db, existing.id, row);
  return { id: existing.id };
}
