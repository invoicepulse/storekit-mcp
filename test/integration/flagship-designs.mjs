import assert from 'node:assert/strict';
import { startTestStore, TEST_ORIGIN } from '../helpers/integration-store.mjs';

// One built Worker per design. The helper isolates D1 and blocks external services.
for (const design of ['stillwell', 'tutti']) {
  const { db, mf, post, send } = await startTestStore();
  try {
    const html = async (path) => {
      const res = await send(path);
      assert.equal(res.status, 200, path);
      return res.text();
    };
    for (const id of [design, 'studio', design]) {
      const saved = await post('/admin/settings', { _action: 'save_design', design: id }, { 'x-requested-with': 'fetch' });
      assert.equal(saved.status, 204);
      assert.ok((await html('/')).includes('/' + id + '.'), id);
    }
    assert.match(await html('/'), /role="status"/);
    const added = await post('/api/admin/products', {
      name: 'Test shirt', description: 'An isolated fixture', price: '10.00', stock: '5', active: 'on', currency: 'usd',
    });
    assert.equal(added.status, 303);
    const product = await db.prepare('SELECT * FROM products').first();
    assert.ok((await html('/')).includes('/products/' + product.slug));
    await db.prepare("UPDATE products SET variant_label = 'Size' WHERE id = ?").bind(product.id).run();
    await db.prepare(
      `INSERT INTO product_variants (product_id, public_id, label, price_cents, stock, active, position)
       VALUES (?, 'var_0123456789', 'Large', 1500, 1, 1, 0), (?, 'var_9876543210', 'Small', 1200, 0, 1, 1)`,
    ).bind(product.id, product.id).run();
    const detail = '/products/' + product.slug;
    const page = await html(detail);
    assert.match(page, /data-options-form/);
    assert.match(page, /<input[^>]+value="var_9876543210"[^>]+disabled/);
    assert.match(page, /data-price-display/);
    const payment = await post('/checkout', {
      method: 'demo', product_id: product.public_id, variant_id: 'var_0123456789',
    });
    const pay = new URL(payment.headers.get('location'), TEST_ORIGIN).pathname;
    assert.match(pay, /^\/pay\/otk_/);
    const paid = await post(pay, { outcome: 'approve', email: 'buyer@example.com' });
    assert.equal(paid.status, 303);
    assert.match(await html(new URL(paid.headers.get('location'), TEST_ORIGIN).pathname), /Your order is confirmed/);
    assert.match(await html(detail), /Sold out/i);
    assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
    console.log(design, 'switch, empty, single item, variants, demo payment and sold-out checks passed');
  } finally {
    await mf.dispose();
  }
}
