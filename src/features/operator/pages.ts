import { env } from 'cloudflare:workers';
import { getConfig } from '../../config';
import { CACHE_TAG } from '../cache/tags';
import { mediaUrl } from '../media/url';
import { menuReferencesFor } from '../navigation/admin';
import type { MenuLocation } from '../navigation/db';
import { deletePage, getPage, listPages, type Page, type PageSummary } from '../pages/db';
import { pageTextError, type PageFields } from '../pages/form';
import { DEFAULT_PAGE_LAYOUT, normalizePageLayout, PAGE_LAYOUT_KEYS } from '../pages/layouts';
import { savePage, saveWarning, startPage } from '../pages/save';
import { getSetting } from '../settings/db';
import { serializeHomeTarget } from '../settings/home';
import { findPage } from './find';
import {
  OperatorError,
  publicIdOf,
  storeLink,
  type OperationContext,
  type Operations,
  type Outcome,
} from './operation';

const PURGE = [CACHE_TAG.shell];

function summary(page: PageSummary, inMenus: MenuLocation[], context: OperationContext) {
  return {
    id: publicIdOf(page),
    slug: page.slug,
    title: page.title,
    published: page.published === 1,
    layout: normalizePageLayout(page.layout),
    in_menus: inMenus,
    url: storeLink(context, `/pages/${page.slug}`),
    updated_at: page.updated_at,
  };
}

const menusLinkingTo = async (page: Page) =>
  (await menuReferencesFor(env.DB, 'page', [page.id])).get(page.id) ?? [];

/** Admin's rules for a page's fields. Run in full before anything is saved. */
function checked(fields: {
  title: string;
  slug?: string;
  body_markdown: string;
  layout: string;
  published: boolean;
}): PageFields {
  const title = fields.title.trim();
  const error = pageTextError(title, fields.body_markdown);
  if (error) throw new OperatorError(error);

  // Admin offers a list, so it can quietly fall back to the default. Here an unknown
  // layout is a mistake the assistant should hear about.
  const layout = PAGE_LAYOUT_KEYS.find((key) => key === fields.layout);
  if (!layout) {
    throw new OperatorError(`No layout called ${fields.layout}. Use ${PAGE_LAYOUT_KEYS.join(', ')}.`);
  }
  return {
    title,
    slug: fields.slug?.trim() ?? '',
    body_markdown: fields.body_markdown,
    published: fields.published ? 1 : 0,
    layout,
  };
}

/** Save the fields and report the page as it was really stored. */
async function save(page: Page, fields: PageFields, context: OperationContext): Promise<Outcome> {
  const result = await savePage(env.DB, page, fields, { baseUrl: getConfig().images.baseUrl });
  const stored = summary((await getPage(env.DB, page.id))!, await menusLinkingTo(page), context);
  const warning = saveWarning(result);
  return {
    data: {
      ...stored,
      ...(warning && { warning, missing_images: result.unresolved.map((key) => mediaUrl(key)) }),
      ...(stored.in_menus.length === 0 && {
        note:
          `No menu links to this page yet. ${stored.published ? 'Use' : 'Once it is published, use'} ` +
          'add_menu_item so shoppers can find it.',
      }),
    },
    purge: PURGE,
  };
}

export const pagesOperations: Operations<
  'list_pages' | 'get_page' | 'create_page' | 'update_page' | 'delete_page'
> = {
  async list_pages(_input, context) {
    const pages = await listPages(env.DB);
    const menus = await menuReferencesFor(
      env.DB,
      'page',
      pages.map((page) => page.id),
    );
    return {
      data: { pages: pages.map((page) => summary(page, menus.get(page.id) ?? [], context)) },
    };
  },

  async get_page({ id }, context) {
    const page = await findPage(id);
    return {
      data: {
        ...summary(page, await menusLinkingTo(page), context),
        body_markdown: page.body_markdown,
      },
    };
  },

  async create_page({ title, slug, body_markdown = '', layout, published = false }, context) {
    const fields = checked({
      title,
      slug,
      body_markdown,
      layout: layout ?? DEFAULT_PAGE_LAYOUT,
      published,
    });
    return save(await startPage(env.DB, fields.title, fields.slug), fields, context);
  },

  async update_page({ id, title, slug, body_markdown, layout, published }, context) {
    const page = await findPage(id);
    const fields = checked({
      title: title ?? page.title,
      slug,
      body_markdown: body_markdown ?? page.body_markdown,
      layout: layout ?? normalizePageLayout(page.layout),
      published: published ?? page.published === 1,
    });
    return save(page, fields, context);
  },

  async delete_page({ id }) {
    const page = await findPage(id);
    const [menus, homePage] = await Promise.all([
      menusLinkingTo(page),
      getSetting(env.DB, 'home_page'),
    ]);
    // Drops the page and its media associations. The files stay in the library.
    await deletePage(env.DB, page.id);
    return {
      data: {
        deleted: publicIdOf(page),
        title: page.title,
        // Menu items that pointed here stay in the menu but no longer show.
        hidden_from_menus: menus,
        // If so, the storefront goes back to showing the product list there.
        was_home_page: homePage === serializeHomeTarget({ kind: 'page', id: page.id }),
      },
      purge: PURGE,
    };
  },
};
