import { env } from 'cloudflare:workers';
import { formatMoney } from '../../money';
import { categoriesForProduct, listCategories, setProductCategories } from '../categories/db';
import { priceProblem } from '../currency/amounts';
import { getStoreCurrency } from '../currency/store';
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
import { getSetting, getStoreSettings, type StoreSettings } from '../settings/db';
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
  const [currency, categories, images, variants] = await Promise.all([
    getStoreCurrency(env.DB),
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
    price: formatMoney(product.price_cents, currency),
    currency,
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
      price: formatMoney(v.price_cents, currency),
      stock: v.stock,
      active: v.active === 1,
    })),
    download_file: product.file_name,
  };
}

/** Refuse a price the store could not charge, or one worked out in another currency. */
function checkPrice(storeCurrency: string, price: { price_cents?: number; currency?: string }) {
  const problem = priceProblem(storeCurrency, price);
  if (problem) throw new OperatorError(problem);
}

/** Admin's rules for a product, checked before anything is saved. */
function checked(fields: ProductFields, settings: StoreSettings): ProductFields {
  const product = {
    ...fields,
    name: fields.name.trim(),
    description: fields.description?.trim() || null,
  };
  if (!product.name) throw new OperatorError('Name is required.');

  const error = missingWeightError(product);
  if (error && zonesRequireWeight(shippingFor(settings).config)) {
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
    const settings = await getStoreSettings(env.DB);
    checkPrice(settings.currency, input);
    const fields = checked(
      {
        name: input.name,
        description: input.description ?? null,
        price_cents: input.price_cents,
        currency: settings.currency,
        stock: input.stock ?? 0,
        active: input.active === false ? 0 : 1,
        weight_grams: input.weight_grams ?? null,
        requires_shipping: input.requires_shipping === false ? 0 : 1,
      },
      settings,
    );
    const categories = await categoryRows(input.category_ids);

    const slug = await uniqueSlug(env.DB, input.slug?.trim() || fields.name);
    const rowId = await createProduct(env.DB, { ...fields, slug, image_key: null }).catch(
      async (err) => {
        // It refuses a price in a currency Admin has changed since it was read above.
        checkPrice(await getStoreCurrency(env.DB), { currency: settings.currency });
        throw err;
      },
    );
    if (categories?.length) await setProductCategories(env.DB, rowId, categories);
    await reindex(rowId);
    const product = (await getProduct(env.DB, rowId))!;
    return { data: await describe(rowId, context), purge: productTags(product) };
  },

  async update_product(input, context) {
    const [current, settings] = await Promise.all([
      findProduct(input.id),
      getStoreSettings(env.DB),
    ]);
    checkPrice(settings.currency, input);
    const fields = checked(
      {
        name: input.name ?? current.name,
        description: input.description === undefined ? current.description : input.description,
        price_cents: input.price_cents ?? current.price_cents,
        // Every price is in the store currency; the row's own column is only a record.
        currency: settings.currency,
        stock: input.stock ?? current.stock,
        active: input.active === undefined ? current.active : Number(input.active),
        weight_grams: input.weight_grams === undefined ? current.weight_grams : input.weight_grams,
        requires_shipping:
          input.requires_shipping === undefined
            ? current.requires_shipping
            : Number(input.requires_shipping),
      },
      settings,
    );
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
