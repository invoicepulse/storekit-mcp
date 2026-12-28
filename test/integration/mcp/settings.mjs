import assert from 'node:assert/strict';

export default async function settings({ call, refuse, page, sql, check }) {
  const before = await sql('SELECT key, value FROM settings');
  const stored = async () => Object.fromEntries((await sql('SELECT key, value FROM settings')).map((r) => [r.key, r.value]));
  let product;

  await check('the store says what is set up and what is left for Admin', async () => {
    const info = await call('get_store_settings');
    assert.deepEqual([info.setup_complete, info.currency, info.settings.home_page], [true, 'usd', 'catalog']);
    assert.deepEqual([info.settings.cart_enabled, info.settings.tax_enabled], [true, false]);
    assert.match(info.unavailable.tax_enabled, /Stripe/);
    const methods = Object.fromEntries(info.set_in_admin.payments.methods.map((m) => [m.method, m]));
    assert.deepEqual(methods.stripe, { method: 'stripe', configured: false, enabled: false });
    assert.deepEqual(methods.demo, { method: 'demo', configured: true, enabled: true });
    assert.equal(info.set_in_admin.keys_saved.stripe_secret_key, false);
  });

  await check('the assistant can list designs and switch the storefront without a rebuild', async () => {
    const info = await call('get_store_settings');
    assert.equal(info.settings.design, 'default');
    assert.ok(info.designs.some((design) => design.id === 'lab' && design.name === 'Lab'));

    const changed = await call('update_store_settings', { design: 'lab' });
    assert.equal(changed.settings.design, 'lab');
    assert.match((await page('/')).html, /href="[^"]*lab\.[^"]*\.css"/);

    assert.match(await refuse('update_store_settings', { design: 'not-a-design' }), /design|Choose/i);
    assert.equal((await call('get_store_settings')).settings.design, 'lab');
    await call('update_store_settings', { design: 'default' });
  });

  await check('the currency changes only before anything is priced in it', async () => {
    const changed = await call('set_store_currency', { currency: 'JPY' });
    assert.deepEqual(
      [changed.previous_currency, changed.currency, changed.changed],
      ['usd', 'jpy', true],
    );
    assert.match(changed.message, /Currency changed/);
    assert.equal((await call('get_store_settings')).currency, 'jpy');

    const same = await call('set_store_currency', { currency: 'jpy' });
    assert.equal(same.changed, false);
    assert.match(same.message, /already JPY/);
    assert.match(await refuse('set_store_currency', { currency: 'XYZ' }), /currency|Choose/i);

    const priced = await call('create_product', { name: 'Yen Mug', price_cents: 1000, currency: 'jpy' });
    assert.match(await refuse('set_store_currency', { currency: 'usd' }), /has products priced in .*JPY/);
    assert.equal((await call('get_store_settings')).currency, 'jpy');
    await call('delete_product', { id: priced.id });
    await call('set_store_currency', { currency: 'usd' });
  });

  await check('a currency change warns that saved shipping rates keep their numbers', async () => {
    await call('create_shipping_zone', {
      name: 'Japan',
      countries: ['JP'],
      rates: [{ label: 'Standard', pricing: { type: 'flat', amount_cents: 500 } }],
      free_over_cents: 5000,
    });
    const changed = await call('set_store_currency', { currency: 'jpy' });
    assert.match(changed.message, /Shipping rates kept the same numbers/);
    assert.match(changed.message, /get_shipping/);

    const shipping = await call('get_shipping');
    const japan = shipping.zones.find((zone) => zone.name === 'Japan');
    assert.equal(japan.rates[0].pricing.amount_cents, 5);
    assert.equal(japan.free_over_cents, 50);

    await call('set_store_currency', { currency: 'usd' });
    await call('delete_shipping_zone', { name: 'Japan' });
  });

  await check('a new name and announcement show on the storefront straight away', async () => {
    const { settings } = await call('update_store_settings', {
      store_name: 'Fern & Clay', announcement: 'Open day on Saturday', announcement_link: '/pages/open-day',
    });
    assert.deepEqual([settings.store_name, settings.announcement_link], ['Fern & Clay', '/pages/open-day']);
    const { html } = await page('/');
    assert.match(html, /Fern &amp; Clay/);
    assert.match(html, /href="\/pages\/open-day"[^>]*>[^<]*Open day on Saturday|Open day on Saturday/);
    // Changing one half keeps the other.
    const next = await call('update_store_settings', { announcement: 'Sold out!' });
    assert.equal(next.settings.announcement_link, '/pages/open-day');
    await call('update_store_settings', { announcement: null });
    assert.doesNotMatch((await page('/')).html, /Sold out!/);
    assert.equal((await stored()).announcement_href, undefined);
  });

  await check('switching the cart off stops orders, and back on allows them', async () => {
    product = await call('create_product', { name: 'Fern Pot', price_cents: 1500, stock: 3 });
    assert.match((await page(product.url)).html, /Add to (cart|bag|basket)/i);
    await call('update_store_settings', { cart_enabled: false });
    assert.doesNotMatch((await page(product.url)).html, /Add to (cart|bag|basket)/i);
    await call('update_store_settings', { cart_enabled: true });
    assert.match((await page(product.url)).html, /Add to (cart|bag|basket)/i);
  });

  await check('the home page can be a page or a product, with a warning when the list gets lost', async () => {
    const welcome = await call('create_page', { title: 'Welcome', body_markdown: '## Hello there', published: true });
    const changed = await call('update_store_settings', { home_page: welcome.id });
    assert.equal(changed.settings.home_page, welcome.id);
    assert.match(changed.warnings.join(), /No menu links to the product list/);
    assert.match((await page('/')).html, /Hello there/);
    assert.equal((await call('update_store_settings', { home_page: product.id })).settings.home_page, product.id);
    assert.match((await page('/')).html, /Fern Pot/);

    await call('update_page', { id: welcome.id, published: false });
    assert.match(await refuse('update_store_settings', { home_page: welcome.id }), /published page or an active product/);
    assert.deepEqual((await call('update_store_settings', { home_page: 'catalog' })).warnings, []);
    await call('delete_page', { id: welcome.id });
  });

  await check('one bad value saves nothing, and every problem is reported', async () => {
    const was = await stored();
    const reason = await refuse('update_store_settings', {
      store_name: 'Half Saved', time_zone: 'Mars/Base', announcement: 'Hi', announcement_link: 'javascript:alert(1)', tax_enabled: true,
    });
    for (const part of [/Nothing was saved/, /time_zone: .*IANA/, /announcement: .*path like/, /tax_enabled: Configure Stripe/]) assert.match(reason, part);
    assert.deepEqual(await stored(), was);
    assert.match(await refuse('update_store_settings', {}), /at least one setting/);
    assert.match(await refuse('update_store_settings', { logo_media_id: 'med_0000000000' }), /No image/);
  });

  await check('what the store says it cannot do yet, it refuses to switch on', async () => {
    // Which of these apply depends on the keys and bindings of the store being tested.
    const { unavailable } = await call('get_store_settings');
    const switches = {
      tax_enabled: true, discounts_enabled: true, accounts_enabled: true, image_optimize: true,
      image_delivery: 'cloudflare', search_provider: 'semantic',
    };
    assert.ok('tax_enabled' in unavailable && 'search_provider' in unavailable);
    for (const [name, value] of Object.entries(switches)) {
      if (name in unavailable) assert.match(await refuse('update_store_settings', { [name]: value }), new RegExp(`${name}: `));
    }
  });

  await check('a store in the United States can weigh in grams', async () => {
    await call('update_store_settings', { time_zone: 'America/New_York' });
    assert.equal((await call('get_store_settings')).settings.weight_unit, 'lb');
    assert.equal((await call('update_store_settings', { weight_unit: 'g' })).settings.weight_unit, 'g');
  });

  await check('no operator tool ever returns a key, or anything a key could be read from', async () => {
    const secrets = {
      'enc:stripe_secret_key': 'gcm$LEAKEDiv$LEAKEDciphertext',
      'enc:resend_api_key': 'gcm$LEAKEDiv2$LEAKEDciphertext2',
      stripe_webhook_secret: 'whsec_LEAKEDplain',
      admin_password_hash: 'pbkdf2$LEAKEDsalt$LEAKEDhash',
      lnbits_url: 'https://user:LEAKEDpassword@node.example',
      phoenixd_url: 'https://LEAKEDnode.example',
      email_notify_to: 'LEAKEDowner@example.com',
      turnstile_site_key: 'LEAKEDsitekey',
    };
    for (const [key, value] of Object.entries(secrets)) {
      await sql(`INSERT INTO settings (key, value) VALUES ('${key}', '${value}') ON CONFLICT(key) DO UPDATE SET value = excluded.value`);
    }
    const info = await call('get_store_settings');
    assert.deepEqual(
      [info.set_in_admin.keys_saved.stripe_secret_key, info.set_in_admin.keys_saved.opennode_api_key],
      [true, false],
    );
    const answers = [
      info,
      await call('update_store_settings', { store_name: 'Fern & Clay' }),
      ...(await Promise.all(
        ['list_products', 'list_orders', 'list_media', 'list_categories', 'list_pages', 'get_menus', 'get_shipping', 'order_stats'].map((tool) => call(tool)),
      )),
    ];
    assert.doesNotMatch(JSON.stringify(answers), /LEAKED/);
  });

  await call('delete_product', { id: product.id });
  await sql('DELETE FROM settings');
  for (const { key, value } of before) {
    await sql(`INSERT INTO settings (key, value) VALUES ('${key}', '${value.replaceAll("'", "''")}')`);
  }
}
