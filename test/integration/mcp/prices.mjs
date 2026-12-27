import assert from 'node:assert/strict';
import { setStoreCurrency } from '../../../src/features/currency/store.ts';
import { generatePublicId } from '../../../src/features/ids/publicId.ts';

/** Intl puts a no-break space after a code: "KWD 5.120". */
const plain = (value) => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' '));

// `other` is a currency the store does not sell in, with 9,000,000 and 300 written in it.
const STORES = [
  { code: 'jpy', cents: 1000, price: '¥1,000', next: 2480, nextPrice: '¥2,480', net: '¥700', refunded: '¥300', other: 'usd', otherPaid: '$90,000.00', otherRefunded: '$3.00' },
  { code: 'kwd', cents: 5120, price: 'KWD 5.120', next: 7500, nextPrice: 'KWD 7.500', net: 'KWD 4.820', refunded: 'KWD 0.300', other: 'jpy', otherPaid: '¥9,000,000', otherRefunded: '¥300' },
  { code: 'usd', cents: 1999, price: '$19.99', next: 2500, nextPrice: '$25.00', net: '$16.99', refunded: '$3.00', other: 'kwd', otherPaid: 'KWD 9,000.000', otherRefunded: 'KWD 0.300' },
];

/** Every input field that takes money, however deep it sits in the schema. */
const amountFields = (schema) =>
  Object.entries(schema && typeof schema === 'object' ? schema : {}).flatMap(([key, value]) =>
    key.endsWith('_cents') ? [[key, value]] : amountFields(value),
  );

/** Prices in stores that count money differently: whole yen, thousandths of a dinar, cents. */
export default async function prices({ call: callRaw, refuse: refuseRaw, rpc, open, token, db, check }) {
  const call = async (name, args) => plain(await callRaw(name, args));
  const refuse = async (name, args) => plain(await refuseRaw(name, args));
  const products = async () => (await db.prepare('SELECT * FROM products ORDER BY id').all()).results;
  const clearStore = () =>
    db.batch(['refunds', 'order_items', 'orders', 'products'].map((table) => db.prepare(`DELETE FROM ${table}`)));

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

  await check('every amount a tool takes is explained as Stripe counts it', async () => {
    const { result } = await rpc('tools/list', {}, { token, session: await open(token) });
    const explained = result.tools.flatMap(({ name, inputSchema }) =>
      amountFields(inputSchema).map(([field, { description }]) => {
        assert.match(description ?? '', /as Stripe counts it: .*KWD 5\.120.*ISK 500/, `${name}: ${field}`);
        return `${name}.${field}`;
      }),
    );
    for (const field of ['create_product.price_cents', 'save_shipping_rate.amount_cents', 'update_shipping_zone.free_over_cents']) {
      assert.ok(explained.includes(field), `${field} was not found`);
    }
  });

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
        assert.match(await refuse(tool, args), new RegExp(`Nothing was saved.*\\(${code.toUpperCase()}\\)`));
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
    const reason = await refuse('create_product', { name: 'Mug', price_cents: 5124 });
    assert.match(reason, /5124.*multiple of 10\. For example, 5120 is KWD 5\.120\./);
    assert.deepEqual(await products(), []);

    await call('create_product', { name: 'Mug', price_cents: 5120 });
    const before = await products();
    await refuse('update_product', { id: 'mug', price_cents: 5124 });
    assert.deepEqual(await products(), before);
  });

  await check('kwd: shipping rates follow the same rule, and are shown as people write them', async () => {
    const zone = { name: 'Gulf', countries: ['KW'], rates: [{ label: 'Post', pricing: { type: 'flat', amount_cents: 1500 } }] };
    const wrong = { ...zone, rates: [{ label: 'Post', pricing: { type: 'flat', amount_cents: 1504 } }] };
    assert.match(await refuse('create_shipping_zone', wrong), /1504.*amount_cents must be a multiple of 10/);
    assert.match(await refuse('create_shipping_zone', { ...zone, free_over_cents: 20001 }), /20001.*free_over_cents/);
    const saved = await call('create_shipping_zone', { ...zone, free_over_cents: 20000 });
    assert.deepEqual([saved.zone.rates[0].pricing.amount, saved.zone.free_over], ['KWD 1.500', 'KWD 20.000']);
    await db.prepare("DELETE FROM settings WHERE key = 'shipping_config'").run();
  });

  await clearStore();
  await setStoreCurrency(db, 'usd');

  await check('a currency changed while a product is being saved is explained, and nothing is saved', async () => {
    // Acts at the moment of the insert: the store now sells in dinars, so no row is written.
    // That is what the insert's own check does when Admin saved a new currency just before.
    await db
      .prepare(
        `CREATE TRIGGER currency_changed BEFORE INSERT ON products BEGIN
           UPDATE settings SET value = 'kwd' WHERE key = 'currency';
           SELECT RAISE(IGNORE);
         END`,
      )
      .run();
    try {
      const reason = await refuse('create_product', { name: 'Mug', price_cents: 1999 });
      assert.match(reason, /Nothing was saved\. This store sells in Kuwaiti Dinar \(KWD\), not usd/);
      assert.deepEqual(await products(), []);
    } finally {
      await db.prepare('DROP TRIGGER currency_changed').run();
      await setStoreCurrency(db, 'usd');
    }
  });
}
