import assert from 'node:assert/strict';

export default async function products({ call, refuse, page, sql, storeUrl, check }) {
  const catalog = async () => (await (await fetch(`${storeUrl}/api/products?limit=100`)).json()).products;
  let lamp;
  let lighting;

  await check('a new product is on sale straight away, in its category', async () => {
    lighting = await call('create_category', { name: 'Lighting' });
    lamp = await call('create_product', {
      name: ' Desk Lamp ', price_cents: 4999, stock: 7, description: 'Brass, *dimmable*.', category_ids: ['lighting'],
    });
    assert.match(lamp.id, /^prod_/);
    assert.deepEqual(
      [lamp.name, lamp.slug, lamp.currency, lamp.active, lamp.requires_shipping, lamp.categories[0].id],
      ['Desk Lamp', 'desk-lamp', 'usd', true, true, lighting.id],
    );
    const { status, html } = await page(lamp.url);
    assert.equal(status, 200);
    assert.match(html, /Desk Lamp/);
    assert.match(html, /49\.99/);
    assert.match(html, /<em>dimmable<\/em>/);
    assert.match((await page(lighting.url)).html, /Desk Lamp/);
    assert.ok((await catalog()).some((p) => p.id === lamp.id));
  });

  await check('an update changes only what was passed', async () => {
    const updated = await call('update_product', { id: 'desk-lamp', name: 'Reading Lamp', price_cents: 5250 });
    assert.deepEqual(updated, { ...lamp, name: 'Reading Lamp', price_cents: 5250 });
    const { html } = await page(lamp.url);
    assert.match(html, /Reading Lamp/);
    assert.match(html, /52\.50/);
    assert.deepEqual((await call('update_product', { id: lamp.id, category_ids: [] })).categories, []);
    assert.doesNotMatch((await page(lighting.url)).html, /Reading Lamp/);
  });

  await check('hiding a product takes it away from shoppers and keeps it for the owner', async () => {
    await call('update_product', { id: lamp.id, active: false });
    assert.equal((await page(lamp.url)).status, 404);
    assert.ok(!(await catalog()).some((p) => p.id === lamp.id));
    assert.equal((await call('get_product', { id: lamp.id })).active, false);
    assert.ok((await call('list_products')).products.some((p) => p.id === lamp.id && !p.active));
    await call('update_product', { id: lamp.id, active: true });
    assert.equal((await page(lamp.url)).status, 200);
  });

  await check('a price in another currency is refused, not saved as the same number', async () => {
    assert.match(await refuse('create_product', { name: 'Vase', price_cents: 1000, currency: 'EUR' }), /sells in USD/);
    assert.match(await refuse('update_product', { id: lamp.id, currency: 'eur' }), /sells in USD/);
    assert.equal((await call('update_product', { id: lamp.id, currency: 'USD', price_cents: 5250 })).currency, 'usd');
    // A product left over from before a currency change keeps its own until it is repriced.
    await sql(`UPDATE products SET currency = 'eur' WHERE public_id = '${lamp.id}'`);
    assert.equal((await call('update_product', { id: lamp.id, stock: 8 })).currency, 'eur');
    assert.match(await refuse('update_product', { id: lamp.id, currency: 'usd' }), /Pass price_cents too/);
    await call('update_product', { id: lamp.id, currency: 'usd', price_cents: 5250 });
  });

  await check("Admin's other rules apply, and a refused product leaves nothing behind", async () => {
    const count = async () => (await sql('SELECT COUNT(*) AS n FROM products'))[0].n;
    const before = await count();
    assert.match(await refuse('create_product', { name: '  ', price_cents: 1 }), /Name is required/);
    assert.match(await refuse('create_product', { name: 'Vase', price_cents: 1, category_ids: ['nope'] }), /No category/);
    assert.match(await refuse('get_product', { id: '1' }), /Numeric row IDs/);
    assert.match(await refuse('delete_product', { id: 'nope' }), /No product/);
    assert.equal(await count(), before);
  });

  await check('a weight is required only where shipping cannot be priced without one', async () => {
    const byWeight = {
      schema: 3, revision: 1, enabled: true, packageWeightGrams: 0,
      zones: [{ name: 'All', countries: ['*'], freeOverCents: null, rates: [{ label: 'Post', pricing: { type: 'weight', bands: [{ upToGrams: null, amountCents: 500 }] } }] }],
    };
    await sql(`INSERT INTO settings (key, value) VALUES ('shipping_config', '${JSON.stringify(byWeight)}')`);
    try {
      assert.match(await refuse('create_product', { name: 'Vase', price_cents: 1 }), /needs a shipping weight.*Pass weight_grams/);
      for (const fine of [{ weight_grams: 900 }, { requires_shipping: false }, { active: false }]) {
        const vase = await call('create_product', { name: 'Vase', price_cents: 1, ...fine });
        await call('delete_product', { id: vase.id });
      }
    } finally {
      await sql("DELETE FROM settings WHERE key = 'shipping_config'");
    }
  });

  await check('variants are shown, since shoppers buy from their stock', async () => {
    await sql(`INSERT INTO product_variants (product_id, label, price_cents, stock, public_id) SELECT id, 'Large', 6000, 2, 'var_prd0000001' FROM products WHERE public_id = '${lamp.id}'`);
    const [variant] = (await call('get_product', { id: lamp.id })).variants;
    assert.deepEqual(variant, { id: 'var_prd0000001', label: 'Large', price_cents: 6000, stock: 2, active: true });
    await sql("DELETE FROM product_variants WHERE public_id = 'var_prd0000001'");
  });

  await check('deleting a product takes its variants and add-ons with it', async () => {
    const shirt = await call('create_product', { name: 'Shirt', price_cents: 2000, stock: 1 });
    const row = `SELECT id FROM products WHERE public_id = '${shirt.id}'`;
    await sql(`INSERT INTO product_variants (product_id, label, price_cents, stock, public_id) VALUES ((${row}), 'Small', 2000, 1, 'var_prd0000002')`);
    await sql(`INSERT INTO product_extras (product_id, label, price_delta_cents, public_id) VALUES ((${row}), 'Gift wrap', 300, 'xtra_prd0000001')`);
    await call('delete_product', { id: shirt.id });
    const left = await sql('SELECT (SELECT COUNT(*) FROM product_variants) + (SELECT COUNT(*) FROM product_extras) AS n');
    assert.equal(left[0].n, 0);
  });

  await check('an order survives its product, even when it is paid after the product is gone', async () => {
    const order = async (pay) => {
      const print = await call('create_product', { name: 'Print', price_cents: 900, stock: 2, requires_shipping: false });
      const checkout = await (await fetch(`${storeUrl}/api/checkout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: [{ slug: print.slug, quantity: 1 }], method: 'demo' }),
      })).json();
      const approve = async () => {
        const paid = await fetch(checkout.checkout_url, {
          method: 'POST',
          redirect: 'manual',
          headers: { 'content-type': 'application/x-www-form-urlencoded', origin: storeUrl },
          body: 'outcome=approve&email=ana%40example.com',
        });
        assert.equal(paid.status, 303);
      };
      if (pay === 'before') await approve();
      await call('delete_product', { id: print.id });
      if (pay === 'after') await approve();
      return call('get_order', { id: checkout.order_public_id });
    };
    for (const pay of ['before', 'after']) {
      const { order: saved, items } = await order(pay);
      assert.equal(saved.amount_total_cents, 900, `paid ${pay} the delete`);
      assert.deepEqual(items, [{ name: 'Print', quantity: 1, price_cents: 900 }]);
    }
  });

  await check('deleting one is final, and says what else it touched', async () => {
    await call('add_menu_item', { menu: 'footer', type: 'product', target_id: lamp.id });
    await sql(`INSERT INTO settings (key, value) SELECT 'home_page', 'product:' || id FROM products WHERE public_id = '${lamp.id}'`);
    const gone = await call('delete_product', { id: lamp.id });
    assert.deepEqual(gone, { deleted: lamp.id, name: 'Reading Lamp', hidden_from_menus: ['footer'], was_home_page: true });
    assert.equal((await page(lamp.url)).status, 404);
    assert.equal((await page('/')).status, 200);
    assert.match(await refuse('get_product', { id: lamp.id }), /No product/);
    await sql("DELETE FROM settings WHERE key = 'home_page'; DELETE FROM menu_items");
    await call('delete_category', { id: lighting.id });
  });
}
