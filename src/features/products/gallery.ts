import type { D1Database } from '@cloudflare/workers-types';
import { attachMediaToProduct, type AttachResult } from '../media/db';
import { deleteProductImageRow, reorderProductImages, syncPrimaryImage } from './db';
import { clearVariantImage } from './variants';

/**
 * Gallery changes, shared by Admin and the MCP tools. A product's main image is
 * always the first one in its gallery, so each change here works it out again.
 */

/** Add a library image to the end of the gallery. */
export async function addToGallery(
  db: D1Database,
  productId: number,
  mediaId: number,
): Promise<AttachResult> {
  const attached = await attachMediaToProduct(db, productId, mediaId);
  if (attached.ok) await syncPrimaryImage(db, productId);
  return attached;
}

/** Put the gallery in this order. */
export async function reorderGallery(
  db: D1Database,
  productId: number,
  imageIds: number[],
): Promise<void> {
  await reorderProductImages(db, productId, imageIds);
  await syncPrimaryImage(db, productId);
}

/**
 * Take an image off a product. Drops the ASSOCIATION only: the file stays in the
 * media library, where it may still be used by another product, a page, or the
 * logo, and where it is deleted explicitly.
 */
export async function removeFromGallery(
  db: D1Database,
  productId: number,
  imageId: number,
): Promise<void> {
  await deleteProductImageRow(db, imageId);
  await clearVariantImage(db, imageId); // drop dangling variant references
  await syncPrimaryImage(db, productId);
}
