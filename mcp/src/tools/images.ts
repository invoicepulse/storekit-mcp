import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { OperatorFile } from '../../../src/features/operator/contract';
import { MEDIA_PAGE_SIZE } from '../../../src/features/media/db';
import { CREATE, DELETE, READ, UPDATE } from '../annotations';
import { decodeImage, downloadImage, ImageSourceError } from '../image-source';
import { failure } from '../results';
import { runInStorefront } from '../storefront';

const productId = z.string().min(1).describe('prod_… public ID, or a slug');
const imageId = z.string().min(1).describe('pimg_… public ID from get_product');

const source = {
  url: z
    .string()
    .optional()
    .describe('Public https:// address of the image. It is copied into the store'),
  data_base64: z.string().optional().describe('The image itself as base64, up to 2.5 MB'),
  filename: z.string().max(100).optional().describe('Name to show in the image library'),
};

interface Source {
  url?: string;
  data_base64?: string;
  filename?: string;
}

/** The image an assistant pointed at, checked, or a failure that says what was wrong. */
async function load({ url, data_base64, filename }: Source): Promise<OperatorFile> {
  if (url) {
    const file = await downloadImage(url);
    return filename ? { ...file, name: filename } : file;
  }
  return decodeImage(data_base64 ?? '', filename);
}

/** Run a tool that takes an image, turning a refused one into a normal answer. */
async function withImage<Answer>(from: Source, use: (file: OperatorFile) => Promise<Answer>) {
  let file: OperatorFile;
  try {
    file = await load(from);
  } catch (err) {
    if (err instanceof ImageSourceError) return failure(err.message);
    throw err;
  }
  return use(file);
}

const given = (...values: unknown[]) => values.filter((value) => value !== undefined).length;

export function registerImageTools(server: McpServer, env: Env): void {
  server.registerTool(
    'list_media',
    {
      description:
        'List the store’s image library, newest first, one page at a time, with where each image ' +
        'is used. path is what to write in page and product text: ![alt](path).',
      inputSchema: z.strictObject({
        limit: z.number().int().min(1).max(MEDIA_PAGE_SIZE).default(24),
        offset: z.number().int().nonnegative().default(0),
      }),
      annotations: READ,
    },
    (args) => runInStorefront(env, 'list_media', args),
  );

  server.registerTool(
    'upload_media',
    {
      description:
        'Add an image to the library, for a page, the logo or later use. Pass url or ' +
        'data_base64. JPEG, PNG, WebP or GIF, up to 5 MB. Shoppers see it once something uses it. ' +
        'For a product photo, use add_product_image.',
      inputSchema: z.strictObject(source),
      // A url makes this Worker fetch something from the internet.
      annotations: { ...CREATE, openWorldHint: true },
    },
    async (args) => {
      if (given(args.url, args.data_base64) !== 1) return failure('Pass either url or data_base64.');
      return withImage(args, (file) => runInStorefront(env, 'upload_media', { file }));
    },
  );

  server.registerTool(
    'delete_media',
    {
      description:
        'Permanently delete one image from the library. Refused while a product, page or the logo ' +
        'uses it, in a gallery or in text; the answer says where. This cannot be undone.',
      inputSchema: z.strictObject({ id: z.string().min(1).describe('med_… public ID from list_media') }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'delete_media', args),
  );

  server.registerTool(
    'add_product_image',
    {
      description:
        'Add a photo to the end of a product’s gallery. Pass media_id for one already in the ' +
        'library, or url or data_base64 for a new one (JPEG, PNG, WebP or GIF, up to 5 MB). The ' +
        'first photo is the main one, shown in product lists.',
      inputSchema: z.strictObject({
        product_id: productId,
        media_id: z.string().min(1).optional().describe('med_… public ID from list_media'),
        ...source,
        alt: z.string().max(500).optional().describe('What the photo shows, for screen readers and search'),
      }),
      annotations: { ...CREATE, openWorldHint: true },
    },
    async ({ product_id, media_id, alt, ...from }) => {
      if (given(media_id, from.url, from.data_base64) !== 1) {
        return failure('Pass exactly one of media_id, url and data_base64.');
      }
      if (media_id) return runInStorefront(env, 'add_product_image', { product_id, media_id, alt });
      return withImage(from, (file) =>
        runInStorefront(env, 'add_product_image', { product_id, file, alt }),
      );
    },
  );

  server.registerTool(
    'update_product_image',
    {
      description: 'Change a product photo’s description or its place in the gallery, or both.',
      inputSchema: z.strictObject({
        product_id: productId,
        image_id: imageId,
        alt: z.string().max(500).nullable().optional().describe('What the photo shows; null clears it'),
        position: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe('1 makes it the main photo. A number past the end means last'),
      }),
      annotations: UPDATE,
    },
    (args) => runInStorefront(env, 'update_product_image', args),
  );

  server.registerTool(
    'remove_product_image',
    {
      description:
        'Take one photo off a product. The image stays in the library and anywhere else it is ' +
        'used, so add_product_image can put it back.',
      inputSchema: z.strictObject({ product_id: productId, image_id: imageId }),
      annotations: DELETE,
    },
    (args) => runInStorefront(env, 'remove_product_image', args),
  );
}
