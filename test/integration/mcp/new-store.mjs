import assert from 'node:assert/strict';

// A 2x1 red PNG.
const PHOTO =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwHwQBEPgD/U6VwW8AAAAASUVORK5CYII=';

/** The whole job an owner would hand over: fill an empty store and set it up, then sell something. */
export default async function newStore({ call, page, rpc, open, sql, check }) {
  const before = await sql("SELECT key, value FROM settings WHERE key IN ('store_name', 'time_zone', 'logo_image_key', 'announcement', 'shipping_config')");
  const shop = {};

  await check('an assistant fills an empty store', async () => {
    shop.kitchen = await call('create_category', { name: 'Kitchen' });
    shop.mug = await call('create_product', {
      name: 'Harbour Mug',
      price_cents: 1850,
      stock: 12,
      description: 'Stoneware, **dishwasher safe**.',
      weight_grams: 350,
      category_ids: [shop.kitchen.id],
    });
    await call('add_product_image', { product_id: shop.mug.id, data_base64: PHOTO, filename: 'mug.png', alt: 'A blue mug' });
    shop.about = await call('create_page', { title: 'Our workshop', body_markdown: '## Made by hand\n\nIn a small harbour town.', published: true });
    await call('add_menu_item', { menu: 'header', type: 'category', target_id: shop.kitchen.id });
    await call('add_menu_item', { menu: 'footer', type: 'page', target_id: shop.about.id, label: 'About us' });
  });

  await check('and sets it up', async () => {
    const logo = await call('upload_media', { data_base64: PHOTO, filename: 'logo.png' });
    await call('update_store_settings', {
      store_name: 'Harbour & Co',
      time_zone: 'Europe/Lisbon',
      logo_media_id: logo.id,
      announcement: 'Free delivery in Portugal this week',
    });
    await call('create_shipping_zone', {
      name: 'Portugal',
      countries: ['PT'],
      rates: [{ label: 'CTT', pricing: { type: 'flat', amount_cents: 450 } }],
    });
    shop.logoPath = logo.path;
  });

  await check('a shopper sees all of it', async () => {
    const home = (await page('/')).html;
    assert.match(home, /Harbour &amp; Co/);
    assert.match(home, /Free delivery in Portugal this week/);
    assert.ok(home.includes(shop.logoPath), 'the logo is in the header');
    assert.match(home, /Harbour Mug/);
    assert.match(home, /18\.50/);
    assert.match(home, />\s*Kitchen\s*</);
    assert.match(home, />\s*About us\s*</);

    const product = (await page(shop.mug.url)).html;
    assert.match(product, /<strong>dishwasher safe<\/strong>/);
    assert.match(product, /alt="A blue mug"/);
    assert.match((await page(shop.kitchen.url)).html, /Harbour Mug/);
    assert.match((await page(shop.about.url)).html, /<h2>Made by hand<\/h2>/);
  });

  await check('a buyer orders it, and pays the shipping that was set', async () => {
    const session = await open();
    const buy = async (name, args) => {
      const { result } = await rpc('tools/call', { name, arguments: args }, { session });
      return JSON.parse(result.content[0].text);
    };
    const { products } = await buy('browse_products', { q: 'mug' });
    assert.equal(products[0].id, shop.mug.id);
    const checkout = await buy('create_checkout', {
      items: [{ product_id: shop.mug.id, quantity: 2 }],
      method: 'demo',
      ship_to: {
        email: 'ana@example.com', name: 'Ana Sousa', line1: 'Rua Nova 1',
        city: 'Porto', postal: '4000-001', country: 'PT',
      },
    });
    assert.deepEqual(
      [checkout.subtotal_cents, checkout.shipping_cents, checkout.shipping_label, checkout.total_cents],
      [3700, 450, 'CTT', 4150],
    );
    // Approve the demo payment on the pay page, as the buyer would.
    const paid = await fetch(checkout.checkout_url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: new URL(checkout.checkout_url).origin },
      body: 'outcome=approve&email=ana%40example.com',
    });
    assert.equal(paid.status, 303);
    shop.order = checkout.order_public_id;
  });

  await check('the assistant sees the order and marks it shipped', async () => {
    const { orders } = await call('list_orders');
    const order = orders.find((o) => o.id === shop.order);
    assert.deepEqual([order.amount_total_cents, order.ship_address.city], [4150, 'Porto']);
    await call('fulfill_order', { id: shop.order, carrier: 'CTT', tracking_number: 'PT123' });
    assert.equal((await call('get_order', { id: shop.order })).order.fulfillment_status, 'fulfilled');
    assert.equal((await call('get_product', { id: shop.mug.id })).stock, 10);
  });

  await check('hiding the product takes it off sale and keeps it', async () => {
    await call('update_product', { id: shop.mug.id, active: false });
    assert.equal((await page(shop.mug.url)).status, 404);
    assert.equal((await call('get_product', { id: shop.mug.id })).active, false);
  });

  // Leave the store as it was for whichever scenario runs next.
  await call('delete_product', { id: shop.mug.id });
  await call('delete_category', { id: shop.kitchen.id });
  await call('delete_page', { id: shop.about.id });
  await sql("DELETE FROM menu_items; DELETE FROM settings WHERE key IN ('store_name', 'time_zone', 'logo_image_key', 'announcement', 'shipping_config')");
  for (const { key, value } of before) {
    await sql(`INSERT INTO settings (key, value) VALUES ('${key}', '${value.replaceAll("'", "''")}')`);
  }
}
