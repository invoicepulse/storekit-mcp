import { env } from 'cloudflare:workers';
import { getCategoryByPublicId, getCategoryBySlug, type Category } from '../categories/db';
import { parsePublicId, PUBLIC_ID_PREFIXES, type PublicIdKind } from '../ids/publicId';
import { getMediaByPublicId, type Media } from '../media/db';
import { getPageByPublicId, getPageBySlug, type Page } from '../pages/db';
import { getProductByPublicId, getProductBySlug, type Product } from '../products/db';
import { OperatorError } from './operation';

/**
 * Turn the ID or slug an assistant sends into a row, or explain what was wrong.
 * Numeric row IDs are refused rather than looked up, as everywhere else in MCP.
 */
async function find<Row>(
  ref: string,
  kind: PublicIdKind,
  what: string,
  byPublicId: (publicId: string) => Promise<Row | null>,
  bySlug?: (slug: string) => Promise<Row | null>,
): Promise<Row> {
  const value = ref.trim();
  const prefix = `${PUBLIC_ID_PREFIXES[kind]}_…`;
  if (/^\d+$/.test(value)) {
    throw new OperatorError(
      `Numeric row IDs are not accepted. Pass the ${prefix} public ID${bySlug ? ' (or the slug)' : ''}.`,
    );
  }
  const publicId = parsePublicId(value, kind);
  const row = publicId ? await byPublicId(publicId) : bySlug ? await bySlug(value) : null;
  if (!row) throw new OperatorError(`No ${what} with id ${value}.`);
  return row;
}

export const findProduct = (ref: string): Promise<Product> =>
  find(ref, 'product', 'product', (id) => getProductByPublicId(env.DB, id), (slug) =>
    getProductBySlug(env.DB, slug),
  );

export const findCategory = (ref: string): Promise<Category> =>
  find(ref, 'category', 'category', (id) => getCategoryByPublicId(env.DB, id), (slug) =>
    getCategoryBySlug(env.DB, slug),
  );

export const findPage = (ref: string): Promise<Page> =>
  find(ref, 'page', 'page', (id) => getPageByPublicId(env.DB, id), (slug) =>
    getPageBySlug(env.DB, slug),
  );

export const findMedia = (ref: string): Promise<Media> =>
  find(ref, 'media', 'image', (id) => getMediaByPublicId(env.DB, id));
