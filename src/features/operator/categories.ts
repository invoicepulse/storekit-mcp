import { env } from 'cloudflare:workers';
import { CACHE_TAG } from '../cache/tags';
import {
  buildTree,
  deleteCategory,
  flattenTree,
  getCategory,
  listCategories,
  productCounts,
  type Category,
} from '../categories/db';
import { saveCategory } from '../categories/save';
import { menuReferencesFor } from '../navigation/admin';
import { findCategory } from './find';
import { publicIdOf, saved, storeLink, type OperationContext, type Operations } from './operation';

const PURGE = [CACHE_TAG.catalog];

/** The saved category as the assistant sees it, read back rather than assumed. */
async function describe(rowId: number, context: OperationContext) {
  const category = (await getCategory(env.DB, rowId))!;
  const parent = category.parent_id ? await getCategory(env.DB, category.parent_id) : null;
  return {
    id: publicIdOf(category),
    slug: category.slug,
    name: category.name,
    parent_id: parent ? publicIdOf(parent) : null,
    url: storeLink(context, `/categories/${category.slug}`),
  };
}

const parentPublicId = async (ref: string | null | undefined) =>
  ref ? publicIdOf(await findCategory(ref)) : null;

/** The current parent, so an update that does not mention it leaves it alone. */
async function currentParent(category: Category): Promise<string | null> {
  const parent = category.parent_id ? await getCategory(env.DB, category.parent_id) : null;
  return parent?.public_id ?? null;
}

export const categoriesOperations: Operations<
  'list_categories' | 'create_category' | 'update_category' | 'delete_category'
> = {
  async list_categories(_input, context) {
    const [categories, counts] = await Promise.all([listCategories(env.DB), productCounts(env.DB)]);
    const publicIds = new Map(categories.map((c) => [c.id, publicIdOf(c)]));
    const parents = new Map(categories.map((c) => [c.id, c.parent_id]));
    return {
      data: {
        categories: flattenTree(buildTree(categories)).map((c) => ({
          id: publicIds.get(c.id),
          slug: c.slug,
          name: c.name,
          depth: c.depth,
          parent_id: publicIds.get(parents.get(c.id) ?? 0) ?? null,
          product_count: counts.get(c.id) ?? 0,
          url: storeLink(context, `/categories/${c.slug}`),
        })),
      },
    };
  },

  async create_category({ name, slug, parent_id }, context) {
    const { id } = saved(
      await saveCategory(env.DB, {
        name,
        slug: slug ?? '',
        parentPublicId: await parentPublicId(parent_id),
      }),
    );
    return { data: await describe(id, context), purge: PURGE };
  },

  async update_category({ id, name, slug, parent_id }, context) {
    const category = await findCategory(id);
    saved(
      await saveCategory(
        env.DB,
        {
          name: name ?? category.name,
          // Keep the address stable on a rename, as Admin's pre-filled form does.
          slug: slug ?? category.slug,
          parentPublicId:
            parent_id === undefined ? await currentParent(category) : await parentPublicId(parent_id),
        },
        category,
      ),
    );
    return { data: await describe(category.id, context), purge: PURGE };
  },

  async delete_category({ id }) {
    const category = await findCategory(id);
    const [categories, counts, menus] = await Promise.all([
      listCategories(env.DB),
      productCounts(env.DB),
      menuReferencesFor(env.DB, 'category', [category.id]),
    ]);
    await deleteCategory(env.DB, category.id);
    return {
      data: {
        deleted: publicIdOf(category),
        name: category.name,
        moved_up: categories.filter((c) => c.parent_id === category.id).map((c) => c.name),
        products_unlinked: counts.get(category.id) ?? 0,
        // Menu items that pointed here stay in the menu but no longer show.
        hidden_from_menus: menus.get(category.id) ?? [],
      },
      purge: PURGE,
    };
  },
};
