import { env } from 'cloudflare:workers';
import { getConfig } from '../../config';
import { CACHE_TAG } from '../cache/tags';
import { countMedia, listMedia, type Media } from '../media/db';
import { deleteMedia } from '../media/delete';
import { uploadMedia, validateUpload } from '../media/upload';
import { mediaUrl } from '../media/url';
import { mediaUsageForIds } from '../media/usage';
import { listProductImages, setProductImageAlt, type Product } from '../products/db';
import { addToGallery, removeFromGallery, reorderGallery } from '../products/gallery';
import { optimizeUpload } from '../products/imageOptimize';
import { getStorage } from '../storage';
import type { OperatorFile } from './contract';
import { findMedia, findProduct } from './find';
import {
  OperatorError,
  publicIdOf,
  saved,
  storeLink,
  type OperationContext,
  type Operations,
} from './operation';

/** What to clear when a product changes, as Admin does. */
export const productTags = (product: Product) => [
  CACHE_TAG.catalog,
  CACHE_TAG.product(publicIdOf(product)),
];

const imageLink = (key: string, context: OperationContext) =>
  storeLink(context, mediaUrl(key, getConfig().images.baseUrl));

const describeMedia = (media: Media, context: OperationContext) => ({
  id: publicIdOf(media),
  // What page and product text uses. It keeps working if the store's address changes.
  path: mediaUrl(media.image_key),
  url: imageLink(media.image_key, context),
  name: media.original_name,
  mime_type: media.mime_type,
  size_bytes: media.size_bytes,
  width: media.width,
  height: media.height,
});

/** A product's images in order. The first is the main one. */
export async function describeGallery(product: Product, context: OperationContext) {
  return (await listProductImages(env.DB, product.id)).map((image, index) => ({
    id: publicIdOf(image),
    position: index + 1,
    url: imageLink(image.image_key, context),
    alt: image.alt,
  }));
}

/** Put a file in the library the way an Admin upload does. */
async function store({ name, type, bytes }: OperatorFile): Promise<Media> {
  const file = new File([bytes], name, { type });
  const error = validateUpload(file);
  if (error) throw new OperatorError(error);
  return uploadMedia(env.DB, getStorage(), await optimizeUpload(file), name);
}

async function findImage(product: Product, ref: string) {
  const gallery = await listProductImages(env.DB, product.id);
  const image = gallery.find((i) => i.public_id === ref.trim().toLowerCase());
  if (!image) {
    throw new OperatorError(`${product.name} has no image with id ${ref}. get_product lists them.`);
  }
  return { image, gallery };
}

export const imagesOperations: Operations<
  | 'list_media'
  | 'upload_media'
  | 'delete_media'
  | 'add_product_image'
  | 'update_product_image'
  | 'remove_product_image'
> = {
  async list_media({ limit, offset }, context) {
    const [media, total] = await Promise.all([
      listMedia(env.DB, limit, offset),
      countMedia(env.DB),
    ]);
    const usage = await mediaUsageForIds(env.DB, media.map((m) => m.id));
    return {
      data: {
        media: media.map((m) => {
          const used = usage.get(m.id);
          return {
            ...describeMedia(m, context),
            used_by: {
              products: used?.products.map((p) => ({ id: p.public_id, name: p.name })) ?? [],
              pages: used?.pages.map((p) => ({ id: p.public_id, title: p.title })) ?? [],
              logo: used?.logo ?? false,
            },
          };
        }),
        total,
        limit,
        offset,
      },
    };
  },

  // Like Admin's library, uploading and deleting clear no cache: an image nothing
  // uses is on no page.
  async upload_media({ file }, context) {
    return { data: describeMedia(await store(file), context) };
  },

  async delete_media({ id }) {
    const media = await findMedia(id);
    saved(await deleteMedia(env.DB, getStorage(), media));
    return { data: { deleted: publicIdOf(media), name: media.original_name } };
  },

  async add_product_image({ product_id, media_id, file, alt }, context) {
    const product = await findProduct(product_id);
    const media = file ? await store(file) : await findMedia(media_id ?? '');
    const added = await addToGallery(env.DB, product.id, media.id);
    if (!added.ok) throw new OperatorError(added.error);

    const image = (await listProductImages(env.DB, product.id)).find(
      (i) => i.image_key === added.imageKey,
    )!;
    if (alt) await setProductImageAlt(env.DB, image.id, alt);
    return {
      data: { added: publicIdOf(image), images: await describeGallery(product, context) },
      purge: productTags(product),
    };
  },

  async update_product_image({ product_id, image_id, alt, position }, context) {
    if (alt === undefined && position === undefined) {
      throw new OperatorError('Pass alt, position or both.');
    }
    const product = await findProduct(product_id);
    const { image, gallery } = await findImage(product, image_id);
    if (alt !== undefined) await setProductImageAlt(env.DB, image.id, alt ?? '');
    if (position !== undefined) {
      const order = gallery.map((i) => i.id).filter((rowId) => rowId !== image.id);
      order.splice(position - 1, 0, image.id);
      await reorderGallery(env.DB, product.id, order);
    }
    return {
      data: { images: await describeGallery(product, context) },
      purge: productTags(product),
    };
  },

  async remove_product_image({ product_id, image_id }, context) {
    const product = await findProduct(product_id);
    const { image } = await findImage(product, image_id);
    await removeFromGallery(env.DB, product.id, image.id);
    return {
      data: { removed: publicIdOf(image), images: await describeGallery(product, context) },
      purge: productTags(product),
    };
  },
};
