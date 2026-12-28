import assert from 'node:assert/strict';
import { startTestStore, TEST_ORIGIN } from '../helpers/integration-store.mjs';

// End-to-end checkout regressions against the built Worker. Each case gets an
// empty, fully migrated D1 database; the outbound stub makes live payments and
// customer email impossible. Fixtures contain no real customer data.

const ORIGIN = TEST_ORIGIN;
const BUYER = {
  email: 'buyer@example.com',
  name: 'Test Buyer',
  line1: '1 Test Street',
  line2: '',
  city: 'Testville',
  state: '',
  postal: '12345',
  country: 'US',
};

let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures++;
    console.error(`  ✗ ${name}\n    ${error.stack ?? error}`);
  }
};

async function testStore() {
  const store = await startTestStore();
  const { db, post } = store;

  const addProduct = async ({ name = 'Test product', price = '10.00', stock = '5', shipping = true } = {}) => {
    const response = await post('/api/admin/products', {
      name,
      description: 'Isolated checkout fixture.',
      price,
      stock,
      active: 'on',
      ...(shipping ? { requires_shipping: 'on' } : {}),
      currency: 'usd',
    });
    assert.equal(response.status, 303, await response.text());
    assert.doesNotMatch(response.headers.get('location') ?? '', /error=/);
    return db.prepare('SELECT * FROM products ORDER BY id DESC LIMIT 1').first();
  };

  return { ...store, addProduct };
}

console.log('\nDemo checkout, built Worker:');

await check('malformed JSON checkout lines are refused without a 500 or a hold', async () => {
  const store = await testStore();
  try {
    await store.addProduct();
    for (const item of [null, 42, 'product', [], {}]) {
      const response = await store.postJson('/api/checkout', { items: [item], method: 'demo' });
      const text = await response.text();
      assert.equal(response.status, 400, text);
      const body = JSON.parse(text);
      assert.match(body.error ?? '', /item/i);
    }
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM checkout_reservations').first('n'), 0);
    assert.equal((await store.db.prepare('SELECT stock FROM products').first()).stock, 5);
  } finally {
    await store.mf.dispose();
  }
});

await check('direct demo GETs render checkout without consuming inventory', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct();
    const path = `/checkout?method=demo&product_id=${product.public_id}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await store.send(path);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /<form method="POST" action="\/checkout"/);
    }
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM checkout_reservations').first('n'), 0);
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM pending_payments').first('n'), 0);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);
  } finally {
    await store.mf.dispose();
  }
});

await check('the browser demo handoff still reaches payment with one stock hold', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct();
    const fields = { method: 'demo', product_id: product.public_id, country: 'US' };
    const handoff = await store.post('/api/checkout', fields);
    assert.equal(handoff.status, 307, 'preserve the form POST across the in-app handoff');
    const checkoutPath = new URL(handoff.headers.get('location'), ORIGIN).pathname
      + new URL(handoff.headers.get('location'), ORIGIN).search;
    const payment = await store.post(checkoutPath, fields);
    assert.equal(payment.status, 303, await payment.text());
    assert.match(new URL(payment.headers.get('location'), ORIGIN).pathname, /^\/pay\/otk_/);
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM checkout_reservations').first('n'), 1);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 4);
  } finally {
    await store.mf.dispose();
  }
});

await check('direct buy-now requires a real variant and reserves its stock and price', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct({ name: 'Sized test shirt', price: '10.00', stock: '5' });
    await store.db.prepare("UPDATE products SET variant_label = 'Size' WHERE id = ?").bind(product.id).run();
    await store.db.prepare(
      `INSERT INTO product_variants
         (product_id, public_id, label, price_cents, stock, active, position)
       VALUES (?, 'var_0123456789', 'Large', 1500, 2, 1, 0)`,
    ).bind(product.id).run();

    for (const variantId of [null, 'var_9876543210']) {
      const response = await store.post('/checkout', {
        method: 'demo',
        product_id: product.public_id,
        ...(variantId ? { variant_id: variantId } : {}),
      });
      assert.equal(response.status, 303);
      const location = new URL(response.headers.get('location'), ORIGIN);
      assert.equal(location.pathname, `/products/${product.slug}`);
      assert.match(location.searchParams.get('error') ?? '', /choose a Size/);
    }
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM checkout_reservations').first('n'), 0);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);

    const valid = await store.post('/checkout', {
      method: 'demo', product_id: product.public_id, variant_id: 'var_0123456789',
    });
    assert.equal(valid.status, 303);
    assert.match(new URL(valid.headers.get('location'), ORIGIN).pathname, /^\/pay\/otk_/);
    const pending = await store.db.prepare('SELECT items, amount_total_cents FROM pending_payments').first();
    const [item] = JSON.parse(pending.items);
    assert.equal(item.v, 1);
    assert.equal(item.p, 1500);
    assert.match(item.n, /— Large/);
    assert.equal(pending.amount_total_cents, 2000);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);
    assert.equal((await store.db.prepare('SELECT stock FROM product_variants WHERE product_id = ?').bind(product.id).first()).stock, 1);
  } finally {
    await store.mf.dispose();
  }
});

await check('shared cart resolution requires a variant before checkout', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct({ name: 'Cart sized shirt', price: '10.00', stock: '5' });
    await store.db.prepare("UPDATE products SET variant_label = 'Size' WHERE id = ?").bind(product.id).run();
    await store.db.prepare(
      `INSERT INTO product_variants
         (product_id, public_id, label, price_cents, stock, active, position)
       VALUES (?, 'var_0123456789', 'Large', 1500, 2, 1, 0)`,
    ).bind(product.id).run();
    const cartCookie = (key) => `cart=${encodeURIComponent(JSON.stringify({ v: 2, items: { [key]: 1 } }))}`;

    const missing = await store.post(
      '/api/checkout',
      { method: 'demo' },
      { cookie: cartCookie(product.public_id) },
    );
    assert.equal(missing.status, 303);
    assert.equal(new URL(missing.headers.get('location'), ORIGIN).pathname, '/cart');
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM checkout_reservations').first('n'), 0);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);
    assert.equal((await store.db.prepare('SELECT stock FROM product_variants WHERE product_id = ?').bind(product.id).first()).stock, 2);

    const fields = { method: 'demo' };
    const cookie = cartCookie(`${product.public_id}:var_0123456789`);
    const handoff = await store.post('/api/checkout', fields, { cookie });
    assert.equal(handoff.status, 307);
    const location = new URL(handoff.headers.get('location'), ORIGIN);
    const payment = await store.post(location.pathname + location.search, fields, { cookie });
    assert.equal(payment.status, 303);
    assert.match(new URL(payment.headers.get('location'), ORIGIN).pathname, /^\/pay\/otk_/);
    const pending = await store.db.prepare('SELECT items, amount_total_cents FROM pending_payments').first();
    const [item] = JSON.parse(pending.items);
    assert.equal(item.p, 1500);
    assert.match(item.n, /— Large/);
    assert.equal(pending.amount_total_cents, 2000);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);
    assert.equal((await store.db.prepare('SELECT stock FROM product_variants WHERE product_id = ?').bind(product.id).first()).stock, 1);
  } finally {
    await store.mf.dispose();
  }
});

await check('disabled shipping and digital-only checkout charge only the subtotal', async () => {
  for (const mode of ['disabled', 'digital']) {
    const store = await testStore();
    try {
      const product = await store.addProduct({
        name: mode === 'digital' ? 'Digital download' : 'Physical product',
        shipping: mode !== 'digital',
      });
      if (mode === 'disabled') {
        await store.db.prepare(
          `INSERT INTO settings (key, value) VALUES ('shipping_config', ?)`,
        ).bind(JSON.stringify({
          schema: 3,
          revision: 1,
          enabled: false,
          packageWeightGrams: 0,
          zones: [{ name: 'US', countries: ['US'], freeOverCents: null, rates: [{ label: 'Standard', pricing: { type: 'flat', amountCents: 500 } }] }],
        })).run();
      }
      const response = await store.post('/checkout', { method: 'demo', product_id: product.public_id });
      assert.equal(response.status, 303, `${mode}: ${await response.text()}`);
      assert.match(new URL(response.headers.get('location'), ORIGIN).pathname, /^\/pay\/otk_/);
      const pending = await store.db.prepare(
        'SELECT amount_total_cents, shipping_cents, shipping_label, delivery_method, ship_address, email FROM pending_payments',
      ).first();
      assert.deepEqual(
        [pending.amount_total_cents, pending.shipping_cents, pending.shipping_label, pending.delivery_method, pending.ship_address, pending.email],
        [1000, 0, null, null, null, null],
        mode,
      );
      const payPage = await store.send(new URL(response.headers.get('location'), ORIGIN).pathname);
      assert.equal(payPage.status, 200);
      const html = await payPage.text();
      assert.match(html, /Pay \$10\.00/);
      assert.doesNotMatch(html, /\$5\.00/);
    } finally {
      await store.mf.dispose();
    }
  }
});

await check('an unknown guest order token is not a payment confirmation', async () => {
  const store = await testStore();
  try {
    const response = await store.send('/order/otk_Aa12Aa12Aa12Aa12Aa12AA');
    assert.equal(response.status, 404);
    assert.doesNotMatch(await response.text(), /payment went through/i);
  } finally {
    await store.mf.dispose();
  }
});

await check('unpaid and expired demo pages are honest, and expiry restores stock', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct();
    const checkout = await store.postJson('/api/checkout', {
      items: [{ product_id: product.public_id, quantity: 1 }], method: 'demo', ship_to: BUYER,
    });
    assert.equal(checkout.status, 200);
    const session = await checkout.json();
    const payPath = new URL(session.checkout_url).pathname;
    const statusPath = new URL(session.order_status_url).pathname;
    const orderPath = statusPath.slice(0, -'/status'.length);

    const waiting = await store.send(orderPath);
    assert.equal(waiting.status, 200);
    assert.match(await waiting.text(), /not paid yet/i);
    assert.doesNotMatch(await (await store.send(orderPath)).text(), /payment went through/i);

    await store.db.prepare("UPDATE pending_payments SET expires_at = datetime('now', '-1 minute')").run();
    await store.db.prepare("UPDATE checkout_reservations SET expires_at = datetime('now', '-1 minute')").run();
    const expiredOrderPage = await store.send(orderPath);
    assert.equal(expiredOrderPage.status, 200);
    assert.match(await expiredOrderPage.text(), /Checkout expired/);
    assert.equal(
      (await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock,
      5,
      'the HTML expiry path must release the hold too',
    );

    const expiredStatus = await store.send(statusPath);
    assert.equal(expiredStatus.status, 200);
    assert.equal((await expiredStatus.json()).status, 'expired');
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);

    const payPage = await store.send(payPath);
    assert.match(await payPage.text(), /Checkout expired/);
    const lateApproval = await store.post(payPath, { outcome: 'approve', email: BUYER.email });
    assert.equal(lateApproval.status, 200);
    assert.match(await lateApproval.text(), /Checkout expired/);
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 0);

    const orderPage = await store.send(orderPath);
    assert.equal(orderPage.status, 200);
    const html = await orderPage.text();
    assert.match(html, /Checkout expired/);
    assert.doesNotMatch(html, /payment went through|http-equiv="refresh"/i);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 5);
  } finally {
    await store.mf.dispose();
  }
});

await check('a hosted pending payment keeps confirming instead of looping to /pay', async () => {
  const store = await testStore();
  try {
    const token = 'otk_Aa12Aa12Aa12Aa12Aa12AA';
    const orderId = 'ord_0123456789';
    await store.db.batch([
      store.db.prepare('INSERT INTO order_guest_access (order_public_id, access_token) VALUES (?, ?)').bind(orderId, token),
      store.db.prepare(
        `INSERT INTO checkout_reservations (public_id, items, payment_method, status, expires_at)
         VALUES (?, ?, 'opennode', 'active', datetime('now', '+10 minutes'))`,
      ).bind(orderId, JSON.stringify([{ productId: 1, name: 'Hosted item', priceCents: 1000, quantity: 1 }])),
      store.db.prepare(
        `INSERT INTO pending_payments
           (public_id, payment_hash, backend, amount_total_cents, currency, status, expires_at)
         VALUES (?, 'opennode_charge_test', 'opennode', 1000, 'usd', 'pending', NULL)`,
      ).bind(orderId),
    ]);
    const page = await store.send(`/order/${token}`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Confirming your order/);
    assert.match(html, /http-equiv="refresh"/);
    assert.doesNotMatch(html, /not paid yet|Return to payment|Checkout expired/);
    assert.doesNotMatch(html, new RegExp(`href="/pay/${token}"`));

    const status = await store.send(`/order/${token}/status`);
    assert.equal(status.status, 200);
    assert.equal((await status.json()).status, 'confirming');
  } finally {
    await store.mf.dispose();
  }
});

await check('an expired Lightning invoice is expired in HTML and JSON during the reservation grace window', async () => {
  const store = await testStore();
  try {
    const token = 'otk_Aa12Aa12Aa12Aa12Aa12AA';
    const orderId = 'ord_0123456789';
    await store.db.batch([
      store.db.prepare('INSERT INTO order_guest_access (order_public_id, access_token) VALUES (?, ?)').bind(orderId, token),
      store.db.prepare(
        `INSERT INTO checkout_reservations (public_id, items, payment_method, status, expires_at)
         VALUES (?, ?, 'lightning', 'active', datetime('now', '+5 minutes'))`,
      ).bind(orderId, JSON.stringify([{ productId: 1, name: 'Lightning item', priceCents: 1000, quantity: 1 }])),
      store.db.prepare(
        `INSERT INTO pending_payments
           (public_id, payment_hash, backend, amount_total_cents, currency, status, expires_at)
         VALUES (?, 'lnbits_invoice_test', 'lnbits', 1000, 'usd', 'pending', datetime('now', '-1 second'))`,
      ).bind(orderId),
    ]);
    const page = await store.send(`/order/${token}`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Checkout expired/);

    const status = await store.send(`/order/${token}/status`);
    assert.equal(status.status, 200);
    assert.equal((await status.json()).status, 'expired');
    assert.equal(
      (await store.db.prepare('SELECT status FROM checkout_reservations WHERE public_id = ?').bind(orderId).first()).status,
      'active',
      'the separate reservation grace window is not the invoice clock',
    );
  } finally {
    await store.mf.dispose();
  }
});

await check('demo decline, approval and replay create one order and one stock decrement', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct();
    const checkout = await store.postJson('/api/checkout', {
      items: [{ product_id: product.public_id, quantity: 1 }], method: 'demo', ship_to: BUYER,
    });
    const session = await checkout.json();
    const payPath = new URL(session.checkout_url).pathname;
    const declined = await store.post(payPath, { outcome: 'decline', email: BUYER.email });
    assert.equal(declined.status, 200);
    assert.match(await declined.text(), /Payment declined/);
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 0);

    const paid = await store.post(payPath, { outcome: 'approve', email: BUYER.email });
    assert.equal(paid.status, 303);
    const orderPath = new URL(paid.headers.get('location'), ORIGIN).pathname;
    assert.match(orderPath, /^\/order\/otk_/);
    const replay = await store.post(payPath, { outcome: 'approve', email: BUYER.email });
    assert.equal(replay.status, 303);
    assert.equal(new URL(replay.headers.get('location'), ORIGIN).pathname, orderPath);
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
    assert.equal(await store.db.prepare('SELECT COUNT(*) AS n FROM order_items').first('n'), 1);
    assert.equal((await store.db.prepare('SELECT stock FROM products WHERE id = ?').bind(product.id).first()).stock, 4);
    assert.equal((await store.db.prepare('SELECT status FROM checkout_reservations').first()).status, 'settled');
    const confirmation = await store.send(orderPath);
    assert.match(await confirmation.text(), /Your order is confirmed/);
  } finally {
    await store.mf.dispose();
  }
});

await check('a zero-total digital demo order stays paid and downloadable', async () => {
  const store = await testStore();
  try {
    const product = await store.addProduct({ name: 'Free guide', price: '0.00', stock: '1', shipping: false });
    await store.db.prepare(
      `UPDATE products
          SET file_key = 'deliverables/task7/free-guide.txt', file_name = 'free-guide.txt',
              file_mime = 'text/plain', file_size_bytes = 16
        WHERE id = ?`,
    ).bind(product.id).run();
    const files = await store.mf.getR2Bucket('FILES');
    await files.put('deliverables/task7/free-guide.txt', 'free guide text', {
      httpMetadata: { contentType: 'text/plain' },
    });

    const checkout = await store.postJson('/api/checkout', {
      items: [{ product_id: product.public_id, quantity: 1 }], method: 'demo',
    });
    const session = await checkout.json();
    assert.equal(checkout.status, 200, JSON.stringify(session));
    const statusPath = new URL(session.order_status_url).pathname;
    const confirming = await (await store.send(statusPath)).json();
    assert.equal(confirming.status, 'confirming');
    const itemId = confirming.items[0].item_public_id;
    assert.match(itemId, /^itm_/);

    const paid = await store.post(new URL(session.checkout_url).pathname, {
      outcome: 'approve', email: BUYER.email,
    });
    assert.equal(paid.status, 303);
    const orderPath = new URL(paid.headers.get('location'), ORIGIN).pathname;
    const status = await (await store.send(statusPath)).json();
    assert.equal(status.status, 'paid');
    assert.equal(status.items[0].download_url, `${ORIGIN}${orderPath}/download/${itemId}`);

    const page = await store.send(orderPath);
    const html = await page.text();
    assert.match(html, /Your order is confirmed/);
    assert.match(html, new RegExp(`${orderPath}/download/${itemId}`));
    assert.doesNotMatch(html, /Unavailable after refund|Refunded/);

    const download = await store.send(`${orderPath}/download/${itemId}`);
    const contents = await download.text();
    assert.equal(download.status, 200, contents);
    assert.equal(contents, 'free guide text');
    assert.match(download.headers.get('content-disposition') ?? '', /free-guide\.txt/);
  } finally {
    await store.mf.dispose();
  }
});

if (failures > 0) {
  console.error(`\n${failures} demo checkout check(s) failed`);
  process.exit(1);
}
console.log('\nDemo checkout integration checks passed');
