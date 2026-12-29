import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { startBuiltWorker, TEST_ADMIN_SETUP_TOKEN } from '../helpers/built-worker.mjs';
import { createR2Storage } from '../../src/features/storage/r2.ts';

// demo.ts imports its SQL the way Vite does, with ?raw. Node needs telling.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('?raw')) return nextLoad(url, context);
    const text = readFileSync(new URL(url), 'utf8');
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(text)}` };
  },
});
const { seedDemoCatalog } = await import('../../src/features/seed/demo.ts');

const SLUGS = [
  'merino-wool-beanie',
  'canvas-tote-bag',
  'organic-cotton-tee',
  'linen-button-up-shirt',
  'wool-crew-socks',
  'cast-iron-skillet',
  'pour-over-coffee-set',
  'acacia-cutting-board',
  'stainless-french-press',
  'matte-flatware-set',
  'insulated-water-bottle',
  'packable-down-jacket',
  'trail-daypack',
  'enamel-camp-mug',
  'merino-hiking-socks',
  'wireless-earbuds',
  'bamboo-wireless-charger',
  'mechanical-keyboard',
  'bluetooth-speaker',
  'usb-c-desk-hub',
  'linen-throw-blanket',
  'ceramic-table-lamp',
  'soy-candle',
  'seagrass-basket',
  'stoneware-plant-pot',
  'leather-notebook',
  'brass-fountain-pen',
  'sticky-notes-set',
  'walnut-desk-organizer',
  'linen-hardcover-journal',
];

const { mf, db } = await startBuiltWorker({});
try {
  const bucket = await mf.getR2Bucket('BUCKET');
  const assetPaths = [];
  const options = {
    storage: createR2Storage(bucket),
    async fetchAsset(path) {
      assetPaths.push(path);
      return new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), {
        headers: { 'content-type': 'image/webp' },
      });
    },
  };

  await seedDemoCatalog(db, 'usd', options);
  assert.equal(assetPaths.length, 30, 'every demo product reads one bundled photo');
  assert.equal(new Set(assetPaths).size, 30, 'every bundled photo path is unique');

  for (const slug of SLUGS) {
    const key = `demo/${slug}.webp`;
    const object = await bucket.get(key);
    assert.ok(object, `${key} is stored before its product references it`);
    assert.equal(object.httpMetadata?.contentType, 'image/webp');
  }

  const counts = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM products) AS products,
         (SELECT COUNT(*) FROM media) AS media,
         (SELECT COUNT(*) FROM product_images) AS gallery,
         (SELECT COUNT(*) FROM products WHERE image_key IS NOT NULL) AS primaries,
         (SELECT COUNT(*) FROM product_images WHERE alt IS NOT NULL AND alt <> '') AS alt_text`,
    )
    .first();
  assert.deepEqual(counts, { products: 30, media: 30, gallery: 30, primaries: 30, alt_text: 30 });

  const before = (await db.prepare('SELECT * FROM products ORDER BY id').all()).results;
  await seedDemoCatalog(db, 'usd', options);
  assert.equal(assetPaths.length, 30, 'a complete second seed does not rewrite the assets');
  assert.deepEqual((await db.prepare('SELECT * FROM products ORDER BY id').all()).results, before);
  assert.equal(await db.prepare('SELECT COUNT(*) FROM media').first('COUNT(*)'), 30);
  assert.equal(await db.prepare('SELECT COUNT(*) FROM product_images').first('COUNT(*)'), 30);

  console.log('demo catalog D1/R2 checks passed');
} finally {
  await mf.dispose();
}

async function checkFailedAssetRollsBack() {
  const worker = await startBuiltWorker({});
  try {
    const bucket = await worker.mf.getR2Bucket('BUCKET');
    let calls = 0;
    const options = {
      storage: createR2Storage(bucket),
      async fetchAsset() {
        calls += 1;
        return calls === 7
          ? new Response('missing', { status: 503 })
          : new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), { headers: { 'content-type': 'image/webp' } });
      },
    };
    await assert.rejects(seedDemoCatalog(worker.db, 'usd', options), /returned 503/);
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM products').first('COUNT(*)'), 0);
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM media').first('COUNT(*)'), 0);
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM product_images').first('COUNT(*)'), 0);

    options.fetchAsset = async () =>
      new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), { headers: { 'content-type': 'image/webp' } });
    await seedDemoCatalog(worker.db, 'usd', options);
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM products').first('COUNT(*)'), 30);
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM product_images').first('COUNT(*)'), 30);
    console.log('failed asset leaves no catalog references and can be retried');
  } finally {
    await worker.mf.dispose();
  }
}

await checkFailedAssetRollsBack();

const ORIGIN = 'http://demo-store.test';

async function checkSetup(withDemo) {
  const worker = await startBuiltWorker({});
  const send = (path, init = {}) =>
    worker.mf.dispatchFetch(ORIGIN + path, {
      redirect: 'manual',
      ...init,
      headers: { origin: ORIGIN, ...init.headers },
    });
  try {
    const fields = {
      store_name: 'Demo Test Store',
      time_zone: 'UTC',
      admin_password: 'throwaway-integration-password',
      setup_token: TEST_ADMIN_SETUP_TOKEN,
      currency: 'usd',
    };
    if (withDemo) fields.seed_demo = 'on';
    const setup = await send('/admin/setup', {
      method: 'POST',
      body: new URLSearchParams(fields),
    });
    assert.equal(setup.status, 303, `setup failed: ${(await setup.text()).slice(0, 200)}`);
    assert.match(setup.headers.get('location') ?? '', /^\/admin\?msg=setup-complete$/);

    const response = await send('/api/products?limit=30');
    assert.equal(response.status, 200);
    const catalog = await response.json();
    if (!withDemo) {
      assert.equal(catalog.total, 0, 'leaving the demo checkbox off keeps the catalog empty');
      assert.deepEqual(catalog.products, []);
      assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM media').first('COUNT(*)'), 0);
      assert.equal((await send('/')).status, 200, 'an empty storefront still renders');
      console.log('empty setup built-Worker check passed');
      return;
    }

    assert.equal(catalog.total, 30);
    assert.equal(catalog.products.length, 30);
    assert.equal(new Set(catalog.products.map((product) => product.image)).size, 30);
    for (const product of catalog.products) {
      assert.ok(product.description.length > 20, `${product.slug} has a useful description`);
      assert.ok(product.image.endsWith(`/demo/${product.slug}.webp`), `${product.slug} uses its own photo`);
      const image = await send(new URL(product.image).pathname);
      assert.equal(image.status, 200, `${product.slug} image is served from R2`);
      assert.equal(image.headers.get('content-type'), 'image/webp');
      assert.ok((await image.arrayBuffer()).byteLength > 1000, `${product.slug} image is not empty`);
    }
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM media').first('COUNT(*)'), 30);
    assert.equal(await worker.db.prepare('SELECT COUNT(*) FROM product_images WHERE alt IS NOT NULL').first('COUNT(*)'), 30);
    console.log('demo setup storefront and image-delivery checks passed');
  } finally {
    await worker.mf.dispose();
  }
}

await checkSetup(false);
await checkSetup(true);
