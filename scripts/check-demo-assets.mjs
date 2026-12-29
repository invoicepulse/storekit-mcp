import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readImageDimensions } from '../src/features/media/dimensions.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(`${root}docs/demo-assets.json`, 'utf8'));
const seed = readFileSync(`${root}seed-demo.sql`, 'utf8');
const notices = readFileSync(`${root}docs/demo-assets.md`, 'utf8');

// Independent baseline from the original catalog: Task 6 may change copy and photos,
// never identifiers, names, prices or stock/merchant data.
const BASELINE = [
  ['merino-wool-beanie', 'Merino Wool Beanie', 3200, 60],
  ['canvas-tote-bag', 'Canvas Tote Bag', 2400, 120],
  ['organic-cotton-tee', 'Organic Cotton Tee', 2800, 90],
  ['linen-button-up-shirt', 'Linen Button-Up Shirt', 6800, 40],
  ['wool-crew-socks', 'Wool Crew Socks (3-Pack)', 2200, 150],
  ['cast-iron-skillet', 'Cast Iron Skillet', 4500, 35],
  ['pour-over-coffee-set', 'Ceramic Pour-Over Coffee Set', 5400, 25],
  ['acacia-cutting-board', 'Acacia Wood Cutting Board', 3800, 50],
  ['stainless-french-press', 'Stainless Steel French Press', 4200, 30],
  ['matte-flatware-set', 'Matte Black Flatware Set', 7600, 20],
  ['insulated-water-bottle', 'Insulated Water Bottle', 3400, 100],
  ['packable-down-jacket', 'Packable Down Jacket', 12900, 28],
  ['trail-daypack', 'Trail Daypack 20L', 8900, 22],
  ['enamel-camp-mug', 'Enamel Camp Mug', 1600, 200],
  ['merino-hiking-socks', 'Merino Hiking Socks', 2600, 80],
  ['wireless-earbuds', 'Wireless Earbuds', 9900, 45],
  ['bamboo-wireless-charger', 'Bamboo Wireless Charger', 3900, 60],
  ['mechanical-keyboard', 'Mechanical Keyboard', 11900, 18],
  ['bluetooth-speaker', 'Portable Bluetooth Speaker', 7900, 33],
  ['usb-c-desk-hub', 'USB-C Desk Hub', 4900, 40],
  ['linen-throw-blanket', 'Linen Throw Blanket', 7200, 30],
  ['ceramic-table-lamp', 'Ceramic Table Lamp', 8800, 15],
  ['soy-candle', 'Scented Soy Candle', 2400, 110],
  ['seagrass-basket', 'Woven Seagrass Basket', 4400, 25],
  ['stoneware-plant-pot', 'Stoneware Plant Pot', 2900, 70],
  ['leather-notebook', 'Leather Bound Notebook', 2800, 90],
  ['brass-fountain-pen', 'Brass Fountain Pen', 5800, 35],
  ['sticky-notes-set', 'Recycled Sticky Notes Set', 1200, 200],
  ['walnut-desk-organizer', 'Walnut Desk Organizer', 5200, 24],
  ['linen-hardcover-journal', 'Linen Hardcover Journal', 3400, 65],
];

assert.equal(manifest.license.url, 'https://unsplash.com/license');
assert.match(manifest.license.redistribution, /modification, distribution and commercial use/);
assert.equal(manifest.products.length, BASELINE.length);
assert.deepEqual(manifest.products.map((product) => product.slug), BASELINE.map(([slug]) => slug));
assert.equal(new Set(manifest.products.map((product) => product.source.photoPage)).size, 30);
assert.equal(new Set(manifest.products.map((product) => product.source.rawUrl).filter(Boolean)).size, 29);
assert.equal(manifest.products.filter((product) => product.source.kind === 'generated').length, 1);
assert.equal(manifest.generatedLicense.url, 'https://creativecommons.org/publicdomain/zero/1.0/');
assert.deepEqual(
  readdirSync(`${root}public/demo-products`).filter((file) => file.endsWith('.webp')).sort(),
  BASELINE.map(([slug]) => `${slug}.webp`).sort(),
);

let totalBytes = 0;
for (const [index, [slug, name, price, stock]] of BASELINE.entries()) {
  const product = manifest.products[index];
  assert.equal(product.name, name, `${slug}: name changed`);
  const words = product.description.trim().split(/\s+/).length;
  assert.ok(words >= 35 && words <= 60, `${slug}: ${words} description words`);
  assert.ok(!/[\r\n;]/.test(product.description), `${slug}: description must be one clean paragraph`);
  assert.ok(product.alt.trim().length > 0, `${slug}: missing image alt text`);
  const generated = product.source.kind === 'generated';
  assert.equal(product.license, generated ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://unsplash.com/license');
  assert.ok(product.source.authorName.trim(), `${slug}: missing creator`);
  assert.match(product.source.sha256, /^[a-f0-9]{64}$/);
  if (generated) {
    assert.equal(product.source.photoPage, 'https://replicate.com/black-forest-labs/flux-schnell');
    assert.equal(product.source.rawUrl, null);
    assert.equal(product.source.downloadUrl, null);
    assert.equal(product.source.provider, 'Replicate');
    assert.equal(product.source.model, 'black-forest-labs/flux-schnell');
    assert.ok(product.source.callId && product.source.prompt.includes('bamboo'));
  } else {
    for (const [field, hostname] of [['photoPage', 'unsplash.com'], ['rawUrl', 'images.unsplash.com'], ['downloadUrl', 'images.unsplash.com']]) {
      const url = new URL(product.source[field]);
      assert.equal(url.protocol, 'https:', `${slug}: ${field} is not HTTPS`);
      assert.equal(url.hostname, hostname, `${slug}: unexpected ${field} host`);
    }
    assert.ok(product.source.photoPage.startsWith('https://unsplash.com/photos/'));
  }
  assert.ok(notices.includes(`](${product.source.photoPage})`), `${slug}: source missing from licence documentation`);

  const expectedRow = `SELECT '${name.replaceAll("'", "''")}','${slug}','${product.description.replaceAll("'", "''")}',${price},${stock}`;
  assert.ok(seed.includes(expectedRow), `${slug}: seed row, price or stock differs from the baseline`);
  assert.equal(product.optimized.file, `demo-products/${slug}.webp`);
  assert.equal(product.optimized.width, 1200);
  assert.equal(product.optimized.height, 1200);
  const bytes = readFileSync(`${root}public/${product.optimized.file}`);
  assert.ok(bytes.length > 1000 && bytes.length <= 240_000, `${slug}: ${bytes.length} bytes`);
  assert.equal(bytes.length, product.optimized.bytes, `${slug}: byte size differs from manifest`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), product.optimized.sha256, `${slug}: output hash`);
  assert.deepEqual(readImageDimensions(bytes), { width: 1200, height: 1200 }, `${slug}: dimensions`);
  totalBytes += bytes.length;
}
assert.ok(totalBytes < 5 * 1024 * 1024, `optimized catalog is ${totalBytes} bytes`);
console.log(`30 demo descriptions and photos match their sources, seed rows and hashes (${(totalBytes / 1024 / 1024).toFixed(2)} MiB)`);
