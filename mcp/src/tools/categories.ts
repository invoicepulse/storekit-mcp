import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { CREATE, DELETE, READ, UPDATE } from '../annotations';
import { runInStorefront } from '../storefront';

const id = z.string().min(1).describe('cat_… public ID, or a slug');
const slug = z.string().min(1).optional().describe('Web address part; made from the name if omitted');

export function registerCategoryTools(server: McpServer, env: Env): void {
  server.registerTool(
    'list_categories',
    {
      description:
        'List every category as a tree, each parent followed by its children. depth 0 is top ' +
        'level. product_count counts products placed directly in that category.',
      inputSchema: z.strictObject({}),
      annotations: READ,
    },
    () => runInStorefront(env, 'list_categories', {}),
  );

  server.registerTool(
    'create_category',
    {
      description:
        'Create a category. It gets its own page straight away, but shoppers only find it once ' +
        'you link it with add_menu_item. Put products in it with update_product.',
      inputSchema: z.strictObject({
        name: z.string().min(1),
        slug,
        parent_id: id.nullable().optional().describe('Parent category; omit or null for top level'),
      }),
      annotations: CREATE,
    },
    (args) => runInStorefront(env, 'create_category', args),
  );

  server.registerTool(
    'update_category',
    {
      description:
        'Rename or move a category. Only the fields you pass change. A category cannot go under ' +
        'itself or one of its own sub-categories.',
      inputSchema: z.strictObject({
        id,
        name: z.string().min(1).optional(),
        slug: slug.describe('Changing it breaks existing links to the category'),
        parent_id: id.nullable().optional().describe('New parent category; null moves it to top level'),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_category', args),
  );

  server.registerTool(
    'delete_category',
    {
      description:
        'Permanently delete one category. Its products stay in the store without it, and its ' +
        'sub-categories move up one level. This cannot be undone.',
      inputSchema: z.strictObject({ id }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'delete_category', args),
  );
}
