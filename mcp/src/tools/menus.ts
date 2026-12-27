import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  MAX_MENU_LABEL,
  MENU_CAPS,
  MENU_LOCATIONS,
  MENU_TARGET_TYPES,
  SINGLETON_LABELS,
} from '../../../src/features/navigation/db';
import { CREATE, DELETE, READ, UPDATE } from '../annotations';
import { runInStorefront } from '../storefront';

const id = z.string().min(1).describe('nav_… public ID, from get_menus');
const label = z.string().max(MAX_MENU_LABEL);

export function registerMenuTools(server: McpServer, env: Env): void {
  server.registerTool(
    'get_menus',
    {
      description:
        'Get the links in the storefront header and footer, in order, and the most each menu can ' +
        'hold (limit). text is what shoppers read; label is the wording set for this menu, or null ' +
        "when it uses the target's own name. When visible is false shoppers do not see the link, " +
        'and hidden_reason says why.',
      inputSchema: z.strictObject({}),
      annotations: READ,
    },
    () => runInStorefront(env, 'get_menus', {}),
  );

  server.registerTool(
    'add_menu_item',
    {
      description:
        'Add a link to the end of the storefront header or footer menu; move it with ' +
        `update_menu_item. The header holds ${MENU_CAPS.header} links and the footer ` +
        `${MENU_CAPS.footer}. A page must be published and a product active. Home and catalog can ` +
        'each be in a menu once.',
      inputSchema: z.strictObject({
        menu: z.enum(MENU_LOCATIONS),
        type: z
          .enum(MENU_TARGET_TYPES)
          .describe('What it links to. home is the home page; catalog is the list of all products.'),
        target_id: z
          .string()
          .min(1)
          .optional()
          .describe(
            'The page_…, prod_… or cat_… public ID to link to, or its slug. Required for those ' +
              'three types; leave it out for home and catalog.',
          ),
        label: label
          .optional()
          .describe(
            `Link text, at most ${MAX_MENU_LABEL} characters. If omitted, the link uses the ` +
              `target's own name and follows it when renamed (${SINGLETON_LABELS.home} for home, ` +
              `${SINGLETON_LABELS.catalog} for catalog).`,
          ),
      }),
      annotations: CREATE,
    },
    (args) => runInStorefront(env, 'add_menu_item', args),
  );

  server.registerTool(
    'update_menu_item',
    {
      description:
        "Change a menu link's text, its place in the menu, or both. To move it to the other menu, " +
        'or to point it at something else, remove it and add a new one.',
      inputSchema: z.strictObject({
        id,
        label: label
          .nullable()
          .optional()
          .describe(
            `New link text, at most ${MAX_MENU_LABEL} characters; null goes back to the target's own name`,
          ),
        position: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            'New place in the menu, counting from 1 and including hidden links. Past the end means last.',
          ),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_menu_item', args),
  );

  server.registerTool(
    'remove_menu_item',
    {
      description:
        'Permanently remove one link from the header or footer menu. The page, product or category ' +
        'it points to stays in the store. This cannot be undone, but add_menu_item can add the link ' +
        'again.',
      inputSchema: z.strictObject({ id }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'remove_menu_item', args),
  );
}
