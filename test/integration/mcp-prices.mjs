import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { unstable_splitSqlQuery as splitSql } from 'wrangler';
import { setStoreCurrency } from '../../src/features/currency/store.ts';
import { generatePublicId } from '../../src/features/ids/publicId.ts';

// Prices over MCP, against the bundled Worker, its Durable Object and a D1 with the real
// migrations. An assistant only ever sees what this test sees: the tool list and the text
// a call returns. `npm run mcp:check` bundles the Worker and passes the file in.

const bundle = process.argv[2];
if (!bundle) throw new Error('Run this through `npm run mcp:check`, which bundles the Worker.');

const TOKEN = randomUUID();
const mf = new Miniflare({
  workers: [
    {
      config: {
        name: 'mcp',
        compatibilityDate: '2026-07-20',
        compatibilityFlags: ['nodejs_compat'],
        manifest: {
          mainModule: 'index.js',
          modules: { 'index.js': { type: 'esm', contents: readFileSync(bundle, 'utf8') } },
        },
        exports: { StoreMcp: { type: 'durable-object', storage: 'sqlite' } },
        env: {
          DB: { type: 'd1', id: 'DB' },
          STORE_MCP: { type: 'durable-object', worker: 'mcp', exportName: 'StoreMcp' },
          MCP_TOKEN: { type: 'text', value: TOKEN },
        },
      },
    },
  ],
});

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

/** Open an MCP session and return a function that sends one JSON-RPC request in it. */
async function connect(token) {
  const headers = {
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
    ...(token && { authorization: `Bearer ${token}` }),
  };
  let id = 0;
  const send = async (method, params) => {
    const response = await mf.dispatchFetch('http://mcp.test/mcp', {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    });
    const body = await response.text();
    assert.equal(response.status, 200, `${method}: ${response.status} ${body}`);
    headers['mcp-session-id'] ??= response.headers.get('mcp-session-id');
    const reply = JSON.parse(body.match(/^data: (.*)$/m)[1]);
    assert.ok(reply.result, `${method}: ${JSON.stringify(reply.error)}`);
    return reply.result;
  };
  await send('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'mcp-prices', version: '1.0.0' },
  });
  return send;
}

/** Intl puts a no-break space after a code: "KWD 5.120". */
const plain = (text) => text.replaceAll('\u00a0', ' ');

const db = await mf.getD1Database('DB');
const migrations = new URL('../../migrations/', import.meta.url);
for (const file of readdirSync(migrations).sort()) {
  const statements = splitSql(readFileSync(new URL(file, migrations), 'utf8'));
  await db.batch(statements.map((sql) => db.prepare(sql)));
}

// One session for every currency, so a currency remembered from an earlier call shows up.
const operator = await connect(TOKEN);
const callTool = async (name, args = {}) => {
  const { content, isError } = await operator('tools/call', { name, arguments: args });
  return { isError: isError === true, text: plain(content[0].text) };
};
const call = async (name, args) => {
  const { isError, text } = await callTool(name, args);
  assert.equal(isError, false, text);
  return JSON.parse(text);
};
const products = async () => (await db.prepare('SELECT * FROM products ORDER BY id').all()).results;

/** A paid order for one item, partly refunded. */
async function insertOrder(currency, total, refunded) {
  const publicId = generatePublicId('order');
  const order = '(SELECT id FROM orders WHERE public_id = ?1)';
  await db.batch([
    db
      .prepare(
        `INSERT INTO orders (provider_session_id, public_id, status, amount_total_cents, external_refunded_cents, currency)
         VALUES (?1, ?1, 'paid', ?2, ?3, ?4)`,
      )
      .bind(publicId, total, refunded, currency),
    db
      .prepare(`INSERT INTO order_items (order_id, name, price_cents) VALUES (${order}, 'Mug', ?2)`)
      .bind(publicId, total),
    db
      .prepare(
        `INSERT INTO refunds (public_id, order_id, kind, status, amount_cents, idempotency_key)
         VALUES (?1, ${order}, 'manual_external', 'succeeded', ?2, ?1)`,
      )
      .bind(publicId, refunded),
  ]);
  return publicId;
}

// `other` is a currency the store does not sell in, with 9,000,000 and 300 written in it.
const STORES = [
  { code: 'jpy', cents: 1000, price: '¥1,000', next: 2480, nextPrice: '¥2,480', net: '¥700', refunded: '¥300', other: 'usd', otherPaid: '$90,000.00', otherRefunded: '$3.00' },
  { code: 'kwd', cents: 5120, price: 'KWD 5.120', next: 7500, nextPrice: 'KWD 7.500', net: 'KWD 4.820', refunded: 'KWD 0.300', other: 'jpy', otherPaid: '¥9,000,000', otherRefunded: '¥300' },
  { code: 'usd', cents: 1999, price: '$19.99', next: 2500, nextPrice: '$25.00', net: '$16.99', refunded: '$3.00', other: 'kwd', otherPaid: 'KWD 9,000.000', otherRefunded: 'KWD 0.300' },
];
const clearStore = () =>
  db.batch(['refunds', 'order_items', 'orders', 'products'].map((table) => db.prepare(`DELETE FROM ${table}`)));

for (const store of STORES) {
  const { code, cents, price, next, nextPrice, net, refunded, other, otherPaid, otherRefunded } = store;
  await clearStore();
  assert.equal((await setStoreCurrency(db, code)).ok, true);

  await check(`${code}: every product tool shows ${price} for ${cents}`, async () => {
    const created = await call('create_product', { name: 'Mug', price_cents: cents });
    assert.equal(created.price, price);

    const { products: listed } = await call('list_products');
    const got = await call('get_product', { id: created.id });
    for (const product of [listed[0], got]) {
      assert.deepEqual(
        [product.id, product.price_cents, product.price, product.currency],
        [created.id, cents, price, code],
      );
    }
  });

  await check(`${code}: update_product returns the new price`, async () => {
    // Older versions could save a product in another currency than the store's.
    await db.prepare('UPDATE products SET currency = ?').bind(other).run();
    assert.equal((await call('get_product', { id: 'mug' })).price, price);
    // Naming the right currency is allowed, in any case.
    const changed = { id: 'mug', price_cents: next, currency: code.toUpperCase() };
    assert.equal((await call('update_product', changed)).price, nextPrice);
    assert.equal((await call('update_product', { id: 'mug', stock: 3 })).price, nextPrice);
    const [row] = await products();
    assert.deepEqual([row.price_cents, row.currency, row.stock], [next, code, 3]);
  });

  await check(`${code}: a price in ${other} is refused and writes nothing`, async () => {
    const before = await products();
    for (const [tool, args] of [
      ['create_product', { name: 'Cup', price_cents: cents, currency: other }],
      ['update_product', { id: 'mug', price_cents: cents, currency: other }],
      ['update_product', { id: 'mug', name: 'Cup', currency: 'xyz' }],
    ]) {
      const { isError, text } = await callTool(tool, args);
      assert.equal(isError, true, text);
      assert.match(text, new RegExp(`Nothing was saved.*\\(${code.toUpperCase()}\\)`));
    }
    assert.deepEqual(await products(), before);
  });

  await check(`${code}: totals count only money paid in ${code}`, async () => {
    await insertOrder(code, cents, 300);
    await insertOrder(other, 9_000_000, 300);

    const stats = await call('order_stats');
    assert.deepEqual(stats, {
      count: 2,
      revenue_cents: cents - 300,
      refunded_cents: 300,
      currency: code,
      revenue: net,
      refunded,
    });
    const daily = await call('daily_totals', { days: 2 });
    assert.equal(daily.currency, code);
    const today = daily.days.find((day) => day.orders === 2);
    assert.deepEqual([today.total_cents, today.total], [cents - 300, net]);
  });

  await check(`${code}: an order keeps the currency it was paid in`, async () => {
    const { orders } = await call('list_orders');
    const listed = orders.find((order) => order.currency === other);
    assert.deepEqual([listed.amount_total, listed.refunded], [otherPaid, otherRefunded]);
    const { order, items, refunds } = await call('get_order', { id: listed.id });
    assert.deepEqual(
      [order.amount_total, items[0].price, refunds[0].amount],
      [otherPaid, otherPaid, otherRefunded],
    );
  });
}

await clearStore();
await setStoreCurrency(db, 'kwd');

await check('kwd: a price Stripe cannot charge is refused with a valid example', async () => {
  const { isError, text } = await callTool('create_product', { name: 'Mug', price_cents: 5124 });
  assert.equal(isError, true, text);
  assert.match(text, /5124.*multiple of 10\. For example, 5120 is KWD 5\.120\./);
  assert.deepEqual(await products(), []);

  await call('create_product', { name: 'Mug', price_cents: 5120 });
  const before = await products();
  assert.equal((await callTool('update_product', { id: 'mug', price_cents: 5124 })).isError, true);
  assert.deepEqual(await products(), before);
});

await check('without the token the operator tools are neither listed nor callable', async () => {
  const buyer = await connect();
  const names = async (session) => (await session('tools/list', {})).tools.map((tool) => tool.name);
  const buyerTools = await names(buyer);
  const operatorOnly = (await names(operator)).filter((name) => !buyerTools.includes(name));
  assert.ok(buyerTools.includes('browse_products'));
  assert.ok(operatorOnly.includes('create_product'));
  assert.ok(operatorOnly.includes('order_stats'));

  const before = await products();
  for (const name of operatorOnly) {
    const args = { id: 'mug', name: 'Free mug', price_cents: 0 };
    const { isError, content } = await buyer('tools/call', { name, arguments: args });
    assert.equal(isError, true, name);
    assert.match(content[0].text, new RegExp(`Tool ${name} not found`));
  }
  assert.deepEqual(await products(), before);
  await assert.rejects(connect('wrong-token'), /401 Unauthorized/);
});

await mf.dispose();
if (failures > 0) {
  console.error(`\n${failures} MCP price check(s) failed`);
  process.exit(1);
}
console.log('\nMCP price checks passed');
