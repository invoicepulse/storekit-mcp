import { env } from 'cloudflare:workers';
import { CACHE_TAG } from '../cache/tags';
import { parsePublicId } from '../ids/publicId';
import { addToMenu } from '../navigation/add';
import { unavailableReason } from '../navigation/admin';
import {
  getMenus,
  isSingleton,
  MENU_CAPS,
  normalizeLabel,
  removeMenuItem,
  reorderMenuItems,
  setMenuItemLabel,
  visibleItems,
  type MenuItem,
  type MenuLocation,
  type Menus,
  type MenuTargetType,
} from '../navigation/db';
import { getSetting } from '../settings/db';
import { findCategory, findPage, findProduct } from './find';
import { OperatorError, publicIdOf, saved, storeLink, type OperationContext, type Operations } from './operation';

const PURGE = [CACHE_TAG.shell];

const loadMenus = async () => getMenus(env.DB, await getSetting(env.DB, 'home_page'));

/** An item with the whole menu it is in, in order. */
function find(menus: Menus, match: (item: MenuItem) => boolean) {
  const item = [...menus.header, ...menus.footer].find(match);
  return item ? { item, siblings: menus[item.location] } : null;
}

function describe(item: MenuItem, position: number, context: OperationContext) {
  return {
    id: publicIdOf({ public_id: item.publicId }),
    position,
    type: item.targetType,
    target_id: item.targetPublicId,
    text: item.text,
    label: item.label,
    url: item.targetExists ? storeLink(context, item.href) : null,
    // The storefront's own test for what to show.
    visible: visibleItems([item]).length > 0,
    hidden_reason: unavailableReason(item),
  };
}

/** One saved item as the assistant sees it, read back rather than assumed. */
async function describeSaved(rowId: number, context: OperationContext) {
  const { item, siblings } = find(await loadMenus(), (i) => i.id === rowId)!;
  return { menu: item.location, ...describe(item, siblings.indexOf(item) + 1, context) };
}

/** The item an assistant named. */
async function findItem(ref: string) {
  const publicId = parsePublicId(ref, 'navItem');
  const found = publicId && find(await loadMenus(), (i) => i.publicId === publicId);
  if (!found) throw new OperatorError(`No menu item with id ${ref}. Use a nav_… ID from get_menus.`);
  return found;
}

/**
 * The public ID of what a new link points at, or null for Home and Catalog. The
 * shared rules refuse a draft or a hidden product too, but only say it is not
 * available; here the assistant is told how to fix it.
 */
async function targetOf(type: MenuTargetType, ref: string | undefined): Promise<string | null> {
  if (isSingleton(type)) {
    if (ref) throw new OperatorError(`A ${type} link has no target_id. Leave it out.`);
    return null;
  }
  if (!ref) throw new OperatorError(`Pass target_id, the ID of the ${type} to link to.`);
  if (type === 'category') return publicIdOf(await findCategory(ref));
  if (type === 'product') {
    const product = await findProduct(ref);
    if (product.active !== 1) {
      throw new OperatorError('That product is hidden. Set active to true with update_product first.');
    }
    return publicIdOf(product);
  }
  const page = await findPage(ref);
  if (page.published !== 1) {
    throw new OperatorError('That page is a draft. Set published to true with update_page first.');
  }
  return publicIdOf(page);
}

export const menusOperations: Operations<
  'get_menus' | 'add_menu_item' | 'update_menu_item' | 'remove_menu_item'
> = {
  async get_menus(_input, context) {
    const menus = await loadMenus();
    const menu = (location: MenuLocation) => ({
      limit: MENU_CAPS[location],
      items: menus[location].map((item, index) => describe(item, index + 1, context)),
    });
    return { data: { header: menu('header'), footer: menu('footer') } };
  },

  async add_menu_item({ menu, type, target_id, label }, context) {
    const { id } = saved(
      await addToMenu(env.DB, {
        location: menu,
        targetType: type,
        targetPublicId: await targetOf(type, target_id),
        label,
      }),
    );
    return { data: await describeSaved(id, context), purge: PURGE };
  },

  async update_menu_item({ id, label, position }, context) {
    if (label === undefined && position === undefined) {
      throw new OperatorError('Pass a label, a position, or both.');
    }
    const { item, siblings } = await findItem(id);

    // First, because it is the half that can be refused.
    if (position !== undefined) {
      const order = siblings.map((i) => i.id).filter((rowId) => rowId !== item.id);
      order.splice(position - 1, 0, item.id);
      if (!(await reorderMenuItems(env.DB, item.location, order))) {
        throw new OperatorError('That menu changed at the same moment. Call get_menus and try again.');
      }
    }
    if (label !== undefined) await setMenuItemLabel(env.DB, item.id, normalizeLabel(label));
    return { data: await describeSaved(item.id, context), purge: PURGE };
  },

  async remove_menu_item({ id }) {
    const { item } = await findItem(id);
    await removeMenuItem(env.DB, item.id);
    return {
      data: { removed: publicIdOf({ public_id: item.publicId }), menu: item.location, text: item.text },
      purge: PURGE,
    };
  },
};
