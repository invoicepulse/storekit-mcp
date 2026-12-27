import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { createD1Worker } from '../helpers/d1.mjs';
import { formatMoney, isPriceAmount } from '../../src/money.ts';
import { CURRENCY_CODES, sampleAmount } from '../../src/features/currency/currencies.ts';
import {
  currencyLock,
  getStoreCurrency,
  setStoreCurrency,
} from '../../src/features/currency/store.ts';
import { createProduct } from '../../src/features/products/db.ts';
import {
  SHIPPING_CONFIG_KEY,
  SHIPPING_SCHEMA_VERSION,
  parseRuntimeShippingConfig,
  saveRuntimeShippingConfig,
} from '../../src/features/shipping/settings.ts';

// Changing the store currency against a real D1. The properties here are the ones a
// mocked database cannot show: that the guard inside the write refuses once anything is
// priced in the old currency, that a refusal leaves no trace, that shipping rates move
// in the same transaction, and that the demo catalog lands in the store's own money.
//
// Schema is hand-rolled to the production shape, matching shipping.mjs.
// test/integration/d1-integration.sh remains the sole full-migration gate.

// demo.ts imports its SQL the way Vite does, with ?raw. Node needs telling.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('?raw')) return nextLoad(url, context);
    const text = readFileSync(new URL(url), 'utf8');
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(text)}` };
  },
});
const { seedDemoCatalog } = await import('../../src/features/seed/demo.ts');

const mf = createD1Worker();

let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures++;
    console.error(`  ✗ ${name}\n    ${err.message}`);
  }
};

const TABLES = {
  settings: `key TEXT PRIMARY KEY, value TEXT NOT NULL,
             updated_at TEXT NOT NULL DEFAULT (datetime('now'))`,
  products: `id INTEGER PRIMARY KEY AUTOINCREMENT, public_id TEXT UNIQUE, name TEXT NOT NULL,
             slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '',
             price_cents INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'usd', image_key TEXT,
             stock INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
             weight_grams INTEGER, requires_shipping INTEGER NOT NULL DEFAULT 1`,
  orders: `id INTEGER PRIMARY KEY AUTOINCREMENT, currency TEXT NOT NULL DEFAULT 'usd',
           payment_method TEXT`,
  checkout_reservations: `public_id TEXT PRIMARY KEY, payment_method TEXT NOT NULL DEFAULT 'stripe',
                          status TEXT NOT NULL DEFAULT 'active',
                          expires_at TEXT NOT NULL DEFAULT (datetime('now', '+30 minutes'))`,
  categories: `id INTEGER PRIMARY KEY AUTOINCREMENT, public_id TEXT UNIQUE, name TEXT NOT NULL,
               slug TEXT NOT NULL UNIQUE`,
  product_categories: `product_id INTEGER NOT NULL, category_id INTEGER NOT NULL`,
  // The demo SQL also fills in missing public ids on these.
  ...Object.fromEntries(
    ['product_variants', 'product_extras', 'pages', 'media', 'product_images', 'menu_items'].map(
      (table) => [table, 'id INTEGER PRIMARY KEY AUTOINCREMENT, public_id TEXT UNIQUE'],
    ),
  ),
};

async function freshDb() {
  const db = await mf.getD1Database('DB');
  for (const [table, columns] of Object.entries(TABLES)) {
    await db.exec(`DROP TABLE IF EXISTS ${table}`);
    await db.exec(`CREATE TABLE ${table} (${columns.replace(/\s+/g, ' ')})`);
  }
  return db;
}

const rows = async (db, sql) => (await db.prepare(sql).all()).results;
const settingRows = (db) => rows(db, 'SELECT * FROM settings ORDER BY key');

const product = (currency, slug = 'mug') => ({
  name: 'Mug', slug, description: '', price_cents: 1000, currency, image_key: null,
  stock: 1, active: 1, weight_grams: null, requires_shipping: 1,
});

/** Rates of 5.00, 0 and a band of 7.50, free over 50.00, in US cents. */
const SHIPPING = JSON.stringify({
  schema: SHIPPING_SCHEMA_VERSION,
  revision: 4,
  enabled: true,
  packageWeightGrams: 0,
  zones: [
    {
      name: 'United States',
      countries: ['US'],
      rates: [
        { label: 'Standard', pricing: { type: 'flat', amountCents: 500 } },
        { label: 'Pickup', pricing: { type: 'pickup', amountCents: 0 } },
        { label: 'By weight', pricing: { type: 'weight', bands: [{ upToGrams: null, amountCents: 750 }] } },
      ],
      freeOverCents: 5000,
    },
  ],
});

const saveShipping = (db, value) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').bind(SHIPPING_CONFIG_KEY, value).run();

const readShipping = async (db) =>
  (await db.prepare('SELECT value FROM settings WHERE key = ?').bind(SHIPPING_CONFIG_KEY).first()).value;

await check('an empty store starts in US dollars and can change', async () => {
  const db = await freshDb();
  assert.equal(await getStoreCurrency(db), 'usd');
  assert.equal(await currencyLock(db), null);
  assert.deepEqual(await setStoreCurrency(db, 'JPY'), { ok: true, currency: 'jpy', changed: true });
  assert.equal(await getStoreCurrency(db), 'jpy');
  assert.deepEqual(await setStoreCurrency(db, 'kwd'), { ok: true, currency: 'kwd', changed: true });
  assert.equal(await getStoreCurrency(db), 'kwd');
});

await check('a code outside the list is refused', async () => {
  const db = await freshDb();
  for (const value of ['xyz', '', null, undefined, 5]) {
    const result = await setStoreCurrency(db, value);
    assert.equal(result.reason, 'unsupported', String(value));
  }
  assert.deepEqual(await settingRows(db), []);
});

// Each of these leaves something a new currency would misprice.
const LOCKS = [
  ['a product', "INSERT INTO products (name, slug, price_cents) VALUES ('Mug', 'mug', 1000)", /has products priced in US Dollar \(USD\).*delete every product/],
  ['an order', "INSERT INTO orders (currency) VALUES ('usd')", /has taken orders in US Dollar \(USD\).*can no longer change/],
  ['an open checkout', "INSERT INTO checkout_reservations (public_id) VALUES ('hold')", /A shopper is still paying in US Dollar \(USD\)\. If that checkout expires unpaid/],
  ['a payment still clearing', "INSERT INTO checkout_reservations (public_id, status) VALUES ('hold', 'payment_pending')", /A shopper is still paying in US Dollar \(USD\)\. If that checkout expires unpaid/],
];

for (const [what, insert, message] of LOCKS) {
  await check(`${what} locks the currency, and a refusal writes nothing`, async () => {
    const db = await freshDb();
    await saveShipping(db, SHIPPING);
    await db.prepare(insert).run();
    const before = await settingRows(db);

    const result = await setStoreCurrency(db, 'jpy');
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'locked');
    assert.match(result.message, message);
    assert.deepEqual(await settingRows(db), before);
    assert.equal(await getStoreCurrency(db), 'usd');

    // Saving the form again without touching the currency is not a change.
    assert.deepEqual(await setStoreCurrency(db, 'usd'), { ok: true, currency: 'usd', changed: false });
    assert.deepEqual(await settingRows(db), before);
  });
}

await check('finished and expired checkouts and demo orders do not lock the currency', async () => {
  const db = await freshDb();
  for (const status of ['expired', 'released', 'failed']) {
    await db.prepare('INSERT INTO checkout_reservations (public_id, status) VALUES (?1, ?1)').bind(status).run();
  }
  // Still 'active' because its expiry webhook never arrived.
  await db
    .prepare("INSERT INTO checkout_reservations (public_id, expires_at) VALUES ('lost', datetime('now', '-1 minute'))")
    .run();
  // Any visitor can do these for free.
  await db.prepare("INSERT INTO checkout_reservations (public_id, payment_method) VALUES ('try-out', 'demo')").run();
  await db.prepare("INSERT INTO orders (payment_method) VALUES ('demo')").run();
  assert.equal(await currencyLock(db), null);
  assert.equal((await setStoreCurrency(db, 'jpy')).changed, true);
});

await check('saved shipping rates keep their numbers', async () => {
  for (const [code, amounts] of [
    ['kwd', { flat: 5000, band: 7500, freeOver: 50_000, shown: '5.000' }],
    ['jpy', { flat: 5, band: 8, freeOver: 50, shown: '5' }],
  ]) {
    const db = await freshDb();
    await saveShipping(db, SHIPPING);
    assert.equal((await setStoreCurrency(db, code)).changed, true);

    const parsed = parseRuntimeShippingConfig(await readShipping(db));
    assert.equal(parsed.status, 'valid');
    assert.equal(parsed.config.revision, 5);
    const [zone] = parsed.config.zones;
    assert.deepEqual(
      zone.rates.map((rate) => rate.pricing.amountCents ?? rate.pricing.bands[0].amountCents),
      [amounts.flat, 0, amounts.band],
    );
    assert.equal(zone.freeOverCents, amounts.freeOver);
    assert.equal(formatMoney(zone.rates[0].pricing.amountCents, code).replace(/[^\d.]/g, ''), amounts.shown);
  }
});

/** The same database, except that `between` runs right after its first read answers. */
function interruptedAfterFirstRead(db, between) {
  let pending = between;
  const answer = (statement, method) => async () => {
    const result = await statement[method]();
    const run = pending;
    pending = null;
    await run?.();
    return result;
  };
  const watch = (statement) => ({
    bind: (...values) => watch(statement.bind(...values)),
    first: answer(statement, 'first'),
    all: answer(statement, 'all'),
  });
  return {
    prepare: (sql) => (sql.startsWith('SELECT') ? watch(db.prepare(sql)) : db.prepare(sql)),
    batch: (statements) => db.batch(statements),
  };
}

await check('a double click converts the shipping rates once', async () => {
  const db = await freshDb();
  await saveShipping(db, SHIPPING);
  const second = await setStoreCurrency(
    interruptedAfterFirstRead(db, () => setStoreCurrency(db, 'kwd')),
    'kwd',
  );
  assert.equal(second.reason, 'conflict');
  const { config } = parseRuntimeShippingConfig(await readShipping(db));
  assert.equal(config.zones[0].freeOverCents, 50_000); // 50.00 became 50.000, not 500.000
});

await check('rates typed in the old currency are not saved after a change', async () => {
  const db = await freshDb();
  await setStoreCurrency(db, 'jpy');
  const { enabled, packageWeightGrams, zones } = JSON.parse(SHIPPING);
  const typed = { enabled, packageWeightGrams, zones };
  assert.deepEqual(await saveRuntimeShippingConfig(db, 0, typed, 'usd'), { ok: false, reason: 'conflict' });
  assert.deepEqual((await settingRows(db)).map((row) => row.key), ['currency']);
  assert.equal((await saveRuntimeShippingConfig(db, 0, typed, 'jpy')).ok, true);
});

await check('a saved code we no longer list is not read as dollars', async () => {
  const db = await freshDb();
  await db.prepare("INSERT INTO settings (key, value) VALUES ('currency', 'BGN')").run();
  assert.equal(await getStoreCurrency(db), 'bgn');
  assert.equal((await setStoreCurrency(db, 'eur')).changed, true);
});

await check('a shipping document that cannot be read is left as it is', async () => {
  const db = await freshDb();
  await saveShipping(db, '{"schema": 99');
  assert.equal((await setStoreCurrency(db, 'jpy')).changed, true);
  assert.equal(await readShipping(db), '{"schema": 99');
});

await check('a product priced in the old currency is refused after a change', async () => {
  const db = await freshDb();
  assert.ok(await createProduct(db, product('usd', 'before')));
  await db.prepare('DELETE FROM products').run();
  await setStoreCurrency(db, 'jpy');
  await assert.rejects(createProduct(db, product('usd')), /not in the store currency/);
  assert.deepEqual(await rows(db, 'SELECT id FROM products'), []);
  assert.ok(await createProduct(db, product('jpy')));
});

const DEMO_ROWS = 'SELECT id, slug, price_cents, currency, stock FROM products ORDER BY id';

await check('the demo catalog is priced in the store currency', async () => {
  const usd = await freshDb();
  await seedDemoCatalog(usd, 'usd');
  const dollars = await rows(usd, DEMO_ROWS);
  assert.equal(dollars.length, 30);
  assert.deepEqual([dollars[0].slug, dollars[0].price_cents, dollars[0].currency], ['merino-wool-beanie', 3200, 'usd']);

  for (const { slug, price_cents: cents } of dollars) {
    for (const code of CURRENCY_CODES) {
      const price = sampleAmount(cents, code);
      assert.ok(price > 0 && isPriceAmount(price, code), `${slug} cannot be charged ${price} ${code}`);
      // The seed scales in SQL from the price of one dollar.
      assert.equal((cents * sampleAmount(100, code)) / 100, price, `${slug} ${code}`);
    }
  }

  for (const [code, beanie] of [['jpy', '¥3,200'], ['kwd', 'KWD 32.000'], ['idr', 'IDR 320,000']]) {
    const db = await freshDb();
    await setStoreCurrency(db, code);
    await seedDemoCatalog(db, code);
    const seeded = await rows(db, DEMO_ROWS);
    assert.equal(formatMoney(seeded[0].price_cents, code).replace(/\s/g, ' '), beanie);
    assert.deepEqual(
      seeded,
      dollars.map((row) => ({ ...row, price_cents: sampleAmount(row.price_cents, code), currency: code })),
    );

    await seedDemoCatalog(db, code);
    assert.deepEqual(await rows(db, DEMO_ROWS), seeded, 'a second run changes nothing');
  }
});

await mf.dispose();
if (failures > 0) {
  console.error(`\n${failures} currency setting D1 check(s) failed`);
  process.exit(1);
}
console.log('\ncurrency setting D1 checks passed');
