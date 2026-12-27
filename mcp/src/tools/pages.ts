import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { MAX_BODY, MAX_TITLE } from '../../../src/features/pages/form';
import {
  DEFAULT_PAGE_LAYOUT,
  PAGE_LAYOUT_KEYS,
  PAGE_LAYOUTS,
} from '../../../src/features/pages/layouts';
import { CREATE, DELETE, READ, UPDATE } from '../annotations';
import { runInStorefront } from '../storefront';

const id = z.string().min(1).describe('page_… public ID, or a slug');
const title = z
  .string()
  .min(1)
  .describe(`Shown as the page's main heading. At most ${MAX_TITLE} characters.`);
const slug = z
  .string()
  .min(1)
  .optional()
  .describe('The part of the address after /pages/; made from the title if omitted');
const body = z
  .string()
  .optional()
  .describe(
    `The text below the title, in Markdown, at most ${MAX_BODY.toLocaleString()} characters. HTML ` +
      'tags are shown as text, not run. For an image write ![what it shows](/images/…), with the ' +
      '/images/… path that upload_media or list_media gives.',
  );
const layout = z.enum(PAGE_LAYOUT_KEYS).optional();
const layoutHints = PAGE_LAYOUT_KEYS.map((key) => `${key}: ${PAGE_LAYOUTS[key].hint}`).join(' ');

export function registerPageTools(server: McpServer, env: Env): void {
  server.registerTool(
    'list_pages',
    {
      description:
        'List every content page (About, Shipping, Privacy and so on), drafts included, last ' +
        'changed first. in_menus says which menus link to it. The text is left out; get_page has it.',
      inputSchema: z.strictObject({}),
      annotations: READ,
    },
    () => runInStorefront(env, 'list_pages', {}),
  );

  server.registerTool(
    'get_page',
    {
      description:
        'Get one content page with its Markdown text. Its url only opens for shoppers while ' +
        'published is true.',
      inputSchema: z.strictObject({ id }),
      annotations: READ,
    },
    (args) => runInStorefront(env, 'get_page', args),
  );

  server.registerTool(
    'create_page',
    {
      description:
        'Create a content page at /pages/<slug>. It is a draft, which shoppers cannot open, unless ' +
        'published is true. Nothing in the store links to a new page: once it is published, add it ' +
        'to a menu with add_menu_item so shoppers can find it. If the text uses an image that is ' +
        'not in the media library, the page is saved as a draft and warning says so.',
      inputSchema: z.strictObject({
        title,
        body_markdown: body,
        slug,
        layout: layout.describe(`${layoutHints} ${DEFAULT_PAGE_LAYOUT} if omitted.`),
        published: z.boolean().optional().describe('true puts it online straight away'),
      }),
      annotations: CREATE,
    },
    (args) => runInStorefront(env, 'create_page', args),
  );

  server.registerTool(
    'update_page',
    {
      description:
        'Change, publish or unpublish a content page. Only the fields you pass change. ' +
        'body_markdown replaces the whole text, so read it with get_page first. A draft is not ' +
        'published while an image in its text is missing from the media library; warning says so.',
      inputSchema: z.strictObject({
        id,
        title: title.optional(),
        body_markdown: body,
        slug: slug.describe(
          'The part of the address after /pages/. Changing it breaks links to the page, except in menus.',
        ),
        layout: layout.describe(layoutHints),
        published: z
          .boolean()
          .optional()
          .describe('true puts it online; false hides the page and any menu link to it'),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_page', args),
  );

  server.registerTool(
    'delete_page',
    {
      description:
        'Permanently delete one content page and its text. Images it used stay in the media ' +
        'library. Menu links to it stop showing, and if it was the home page, the product list ' +
        'shows there instead. This cannot be undone; to only hide a page, use update_page with ' +
        'published false.',
      inputSchema: z.strictObject({ id }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'delete_page', args),
  );
}
