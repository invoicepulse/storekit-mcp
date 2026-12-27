import { env } from 'cloudflare:workers';
import { getConfig } from '../../config';
import { categoriesForProduct, listCategories, setProductCategories } from '../categories/db';
import { menuReferencesFor } from '../navigation/admin';
import {
  createProduct,
  deleteProduct,
  getProduct,
  updateProduct,
  type Product,
  type ProductFields,
} from '../products/db';
import { missingWeightError } from '../products/form';
import { uniqueSlug } from '../products/slug';
import { listVariants } from '../products/variants';
import { indexProduct, unindexProduct } from '../search';
import { getSetting, getStoreSettings } from '../settings/db';
import { serializeHomeTarget } from '../settings/home';
import { zonesRequireWeight } from '../shipping/calculator';
import { shippingFor } from '../shipping/effective';
import { findProduct } from './find';
import { describeGallery, productTags } from './images';
import {
  OperatorError,
  publicIdOf,
  storeLink,
  type OperationContext,
  type Operations,
} from './operation';

// Admin's product form saves uploads, files and variants in between these steps, so the
// two share the rules (form.ts, slug.ts, db.ts) and not the sequence.

async function describe(rowId: number, context: OperationContext) {
  const product = (await getProduct(env.DB, rowId))!;
  const [categories, images, variants] = await Promise.all([
    categoriesForProduct(env.DB, product.id),
    describeGallery(product, context),
    listVariants(env.DB, product.id, true),
  ]);
  return {
    id: publicIdOf(product),
    slug: product.slug,
    name: product.name,
    description: product.description,
    price_cents: product.price_cents,
    currency: product.currency,
    stock: product.stock,
    active: product.active === 1,
    weight_grams: product.weight_grams,
    requires_shipping: product.requires_shipping === 1,
    created_at: product.created_at,
    url: storeLink(context, `/products/${product.slug}`),
    categories: categories.map((c) => ({ id: publicIdOf(c), slug: c.slug, name: c.name })),
    images,
    // Shoppers buy a variant when there are any, at its price and from its stock.
    variant_label: product.variant_label,
    variants: variants.map((v) => ({
      id: publicIdOf(v),
      label: v.label,
      price_cents: v.price_cents,
      stock: v.stock,
      active: v.active === 1,
    })),
    download_file: product.file_name,
  };
}

/**
 * The currency to save. Prices are plain numbers, so accepting another currency
 * would keep the number and change what it is worth.
 */
function currencyFor(named: string | undefined, current?: Product, price?: number): string {
  const store = getConfig().currency;
  if (named === undefined) return current?.currency ?? store;
  const wanted = named.trim().toLowerCase();
  if (wanted === current?.currency) return wanted;
  if (wanted !== store) {
    throw new OperatorError(
      `This store sells in ${store.toUpperCase()}. Convert the price and leave currency out.`,
    );
  }
  if (current && price === undefined) {
    throw new OperatorError(`Pass price_cents too: the price changes from ${current.currency.toUpperCase()}.`);
  }
  return wanted;
}

/** Admin's rules for a product, checked before anything is saved. */
async function checked(fields: ProductFields): Promise<ProductFields> {
  const product = {
    ...fields,
    name: fields.name.trim(),
    description: fields.description?.trim() || null,
  };
  if (!product.name) throw new OperatorError('Name is required.');

  const error = missingWeightError(product);
  if (error && zonesRequireWeight(shippingFor(await getStoreSettings(env.DB)).config)) {
    throw new OperatorError(`${error} Pass weight_grams.`);
  }
  return product;
}

/**
 * Row ids for the categories named. One read for all of them, because D1's free plan
 * allows 50 queries per call and saving the links takes one each.
 */
async function categoryRows(refs: string[] | undefined): Promise<number[] | undefined> {
  if (!refs?.length) return refs && [];
  const categories = await listCategories(env.DB);
  return refs.map((ref) => {
    const value = ref.trim().toLowerCase();
    const category = categories.find((c) => c.public_id === value || c.slug === value);
    if (!category) {
      throw new OperatorError(`No category with id ${ref}. list_categories shows them all.`);
    }
    return category.id;
  });
}

/** Keep semantic search in step. It is optional, so it never blocks a save. */
async function reindex(rowId: number): Promise<void> {
  try {
    const product = await getProduct(env.DB, rowId);
    if (product) await indexProduct(product);
  } catch (err) {
    console.error('Search index (MCP) failed:', err);
  }
}

export const productsOperations: Operations<
  'get_product' | 'create_product' | 'update_product' | 'delete_product'
> = {
  async get_product({ id }, context) {
    return { data: await describe((await findProduct(id)).id, context) };
  },

  async create_product(input, context) {
    const fields = await checked({
      name: input.name,
      description: input.description ?? null,
      price_cents: input.price_cents,
      currency: currencyFor(input.currency),
      stock: input.stock ?? 0,
      active: input.active === false ? 0 : 1,
      weight_grams: input.weight_grams ?? null,
      requires_shipping: input.requires_shipping === false ? 0 : 1,
    });
    const categories = await categoryRows(input.category_ids);

    const slug = await uniqueSlug(env.DB, input.slug?.trim() || fields.name);
    const rowId = await createProduct(env.DB, { ...fields, slug, image_key: null });
    if (categories?.length) await setProductCategories(env.DB, rowId, categories);
    await reindex(rowId);
    const product = (await getProduct(env.DB, rowId))!;
    return { data: await describe(rowId, context), purge: productTags(product) };
  },

  async update_product(input, context) {
    const current = await findProduct(input.id);
    const fields = await checked({
      name: input.name ?? current.name,
      description: input.description === undefined ? current.description : input.description,
      price_cents: input.price_cents ?? current.price_cents,
      currency: currencyFor(input.currency, current, input.price_cents),
      stock: input.stock ?? current.stock,
      active: input.active === undefined ? current.active : Number(input.active),
      weight_grams: input.weight_grams === undefined ? current.weight_grams : input.weight_grams,
      requires_shipping:
        input.requires_shipping === undefined
          ? current.requires_shipping
          : Number(input.requires_shipping),
    });
    const categories = await categoryRows(input.category_ids);

    // The address stays the same on a rename, as Admin's pre-filled form keeps it.
    const slug = input.slug?.trim()
      ? await uniqueSlug(env.DB, input.slug, current.id)
      : current.slug;
    // The gallery owns image_key, so it is carried over untouched.
    await updateProduct(env.DB, current.id, { ...fields, slug, image_key: current.image_key });
    if (categories) await setProductCategories(env.DB, current.id, categories);
    await reindex(current.id);
    return { data: await describe(current.id, context), purge: productTags(current) };
  },

  async delete_product({ id }) {
    const product = await findProduct(id);
    const [menus, homePage] = await Promise.all([
      menuReferencesFor(env.DB, 'product', [product.id]),
      getSetting(env.DB, 'home_page'),
    ]);
    await deleteProduct(env.DB, product.id);
    try {
      await unindexProduct(product.id);
    } catch (err) {
      console.error('Search unindex (MCP) failed:', err);
    }
    return {
      data: {
        deleted: publicIdOf(product),
        name: product.name,
        // Menu items that pointed here stay in the menu but no longer show.
        hidden_from_menus: menus.get(product.id) ?? [],
        // If so, the storefront goes back to showing the product list there.
        was_home_page: homePage === serializeHomeTarget({ kind: 'product', id: product.id }),
      },
      purge: productTags(product),
    };
  },
};
