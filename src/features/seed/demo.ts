import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import demoSql from '../../../seed-demo.sql?raw';
import { DEFAULT_CURRENCY, sampleAmount } from '../currency/currencies.ts';
import type { StorageProvider } from '../storage/provider.ts';
import { DEMO_IMAGE_SIZE, DEMO_PRODUCT_IMAGES } from './demo-assets.ts';

/**
 * Optional demo catalog (30 products across 6 categories), offered as a checkbox
 * in the first-run setup wizard. The SQL is bundled as a raw string so the Worker
 * can run it — every insert is `WHERE NOT EXISTS`, so it's safe to re-run.
 */

export interface DemoAssetResponse {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface DemoCatalogAssetOptions {
  storage: StorageProvider;
  /** Read a file bundled in public/, without depending on the public request origin. */
  fetchAsset: (path: string) => Promise<DemoAssetResponse>;
}

/** Split the static, comment-annotated seed file into executable statements. */
function statements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--')) // drop comment lines
    .join('\n')
    .split(';') // every ';' in seed-demo.sql is a statement terminator
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** True when there are no products yet — so seeding is a first-run-only offer. */
export async function catalogIsEmpty(db: D1Database): Promise<boolean> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM products').first<{ n: number }>();
  return (row?.n ?? 0) === 0;
}

async function demoImagesComplete(db: D1Database): Promise<boolean> {
  const placeholders = DEMO_PRODUCT_IMAGES.map(() => '?').join(', ');
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT p.slug) AS n
         FROM products p
         JOIN product_images pi ON pi.product_id = p.id AND pi.image_key = p.image_key
         JOIN media m ON m.image_key = pi.image_key
        WHERE p.slug IN (${placeholders})
          AND pi.alt IS NOT NULL AND pi.alt <> ''`,
    )
    .bind(...DEMO_PRODUCT_IMAGES.map((image) => image.slug))
    .first<{ n: number }>();
  return row?.n === DEMO_PRODUCT_IMAGES.length;
}

interface UploadedDemoImage {
  slug: string;
  key: string;
  alt: string;
  sizeBytes: number;
}

/** Read and store every object before any database row can point at it. */
async function uploadDemoImages(options: DemoCatalogAssetOptions): Promise<UploadedDemoImage[]> {
  return Promise.all(
    DEMO_PRODUCT_IMAGES.map(async ({ slug, alt }) => {
      const path = `/demo-products/${slug}.webp`;
      const response = await options.fetchAsset(path);
      if (!response.ok) throw new Error(`Demo photo ${path} returned ${response.status}`);
      if (response.headers.get('content-type')?.split(';')[0] !== 'image/webp') {
        throw new Error(`Demo photo ${path} is not WebP`);
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > 5 * 1024 * 1024) {
        throw new Error(`Demo photo ${path} has an invalid size`);
      }
      const key = `demo/${slug}.webp`;
      await options.storage.put(key, buffer, 'image/webp');
      return { slug, key, alt, sizeBytes: buffer.byteLength };
    }),
  );
}

/** D1 accepts at most 100 bound parameters per statement; these batches stay below it. */
function demoImageStatements(db: D1Database, images: UploadedDemoImage[]): D1PreparedStatement[] {
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < images.length; i += 10) {
    const chunk = images.slice(i, i + 10);
    const values = chunk.map(() => '(?, ?, ?, ?, ?, ?)').join(', ');
    const bindings = chunk.flatMap((image) => [
      image.key,
      `${image.slug}.webp`,
      'image/webp',
      image.sizeBytes,
      DEMO_IMAGE_SIZE,
      DEMO_IMAGE_SIZE,
    ]);
    stmts.push(
      db
        .prepare(
          `INSERT INTO media (image_key, original_name, mime_type, size_bytes, width, height)
             SELECT asset.column1, asset.column2, asset.column3,
                    asset.column4, asset.column5, asset.column6
               FROM (VALUES ${values}) AS asset
              WHERE NOT EXISTS (SELECT 1 FROM media WHERE media.image_key = asset.column1)`,
        )
        .bind(...bindings),
    );
  }

  const galleryValues = images.map(() => '(?, ?, ?)').join(', ');
  stmts.push(
    db
      .prepare(
        `INSERT INTO product_images (product_id, image_key, position, alt)
           SELECT p.id, asset.column2,
                  (SELECT COALESCE(MAX(position), -1) + 1 FROM product_images WHERE product_id = p.id),
                  asset.column3
             FROM (VALUES ${galleryValues}) AS asset
             JOIN products p ON p.slug = asset.column1
            WHERE NOT EXISTS (
              SELECT 1 FROM product_images pi
               WHERE pi.product_id = p.id AND pi.image_key = asset.column2
            )`,
      )
      .bind(...images.flatMap((image) => [image.slug, image.key, image.alt])),
  );

  stmts.push(
    db
      .prepare(
        `UPDATE products SET image_key = 'demo/' || slug || '.webp'
          WHERE (image_key IS NULL OR image_key = '') AND slug IN (${images.map(() => '?').join(', ')})`,
      )
      .bind(...images.map((image) => image.slug)),
  );
  stmts.push(
    db.prepare(
      "UPDATE media SET public_id = 'med_' || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL",
    ),
    db.prepare(
      "UPDATE product_images SET public_id = 'pimg_' || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL",
    ),
  );
  return stmts;
}

/**
 * Load the demo catalog into D1, priced in the store's currency. Idempotent (guarded
 * inserts); products, media metadata and gallery references commit in one batch.
 * Passing the bundled-asset options also installs all 30 photos in object storage.
 * The asset-free form is kept for focused currency tests and direct SQL fixtures.
 *
 * The SQL inserts US cents and leaves `currency` at its column default, so in any other
 * store those two together mark the rows this batch has just added. Converting them
 * changes the currency too, which is why a second run finds nothing left to convert.
 */
export async function seedDemoCatalog(
  db: D1Database,
  currency: string,
  assets?: DemoCatalogAssetOptions,
): Promise<void> {
  const stmts = statements(demoSql).map((s) => db.prepare(s));
  if (stmts.length === 0) return;
  if (assets && !(await demoImagesComplete(db))) {
    const images = await uploadDemoImages(assets);
    stmts.push(...demoImageStatements(db, images));
  }
  if (currency !== DEFAULT_CURRENCY) {
    stmts.push(
      db
        .prepare(
          'UPDATE products SET price_cents = price_cents * ?1 / 100, currency = ?2 WHERE currency = ?3',
        )
        .bind(sampleAmount(100, currency), currency, DEFAULT_CURRENCY),
    );
  }
  await db.batch(stmts);
}
