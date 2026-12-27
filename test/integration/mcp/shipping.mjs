import assert from 'node:assert/strict';

const flat = (amount_cents) => ({ type: 'flat', amount_cents });
/** A rate at that price, as the tools show it. */
const shown = (label, amount_cents) => ({ label, price: `$${(amount_cents / 100).toFixed(2)}`, pricing: flat(amount_cents) });
const BROKEN = "INSERT INTO settings (key, value) VALUES ('shipping_config', '{bad') ON CONFLICT(key) DO UPDATE SET value = excluded.value";

export default async function shipping({ call, refuse, sql, storeUrl, check }) {
  // The store takes 20 checkouts a minute from one address, so order only where it proves something.
  const orders = [];

  /** Order an Anvil (1000 minor units, 400 g) the way a shopper's assistant would. */
  const order = async (country, { quantity = 1, label } = {}) => {
    const response = await fetch(`${storeUrl}/api/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        items: [{ slug: 'ship-anvil', quantity }],
        method: 'demo',
        ship_to: { email: 'a@example.com', name: 'A', line1: '1 Rd', city: 'X', postal: '1', country },
        ...(label && { shipping_label: label }),
      }),
    });
    const result = await response.json();
    if (result.order_public_id) orders.push(result.order_public_id);
    return result;
  };
  const charged = async (...args) => {
    const result = await order(...args);
    assert.equal(result.error, undefined);
    return [result.shipping_label, result.shipping_cents, result.total_cents];
  };
  const zoneNames = async () => (await call('get_shipping')).zones.map((zone) => zone.name);

  await sql("INSERT INTO products (name, slug, price_cents, stock, public_id, weight_grams) VALUES ('Anvil', 'ship-anvil', 1000, 500, 'prod_ship000001', 400)");

  try {
    await check('before any change, the zones the store was deployed with are shown', async () => {
      const shipping = await call('get_shipping');
      assert.deepEqual([shipping.source, shipping.enabled, shipping.problem], ['build-time', true, undefined]);
      assert.deepEqual(shipping.zones, [
        {
          name: 'United States',
          countries: ['US'],
          free_over_cents: 5000,
          free_over: '$50.00',
          rates: [
            shown('Standard', 500),
            shown('Express', 1500),
          ],
        },
      ]);
    });

    await check('a rest-of-world zone reaches a country nobody shipped to, and the built-in zone survives', async () => {
      assert.match((await order('BR')).error, /does not ship to BR/);
      await call('create_shipping_zone', { name: 'Everywhere else', countries: ['*'], rates: [{ label: 'World', pricing: flat(3000) }] });
      assert.deepEqual(await charged('BR'), ['World', 3000, 4000]);
      assert.deepEqual(await charged('US'), ['Standard', 500, 1500]);
      const { source, zones } = await call('get_shipping');
      assert.equal(source, 'admin');
      assert.deepEqual([zones[0].name, zones[0].free_over_cents, zones[0].rates.length], ['United States', 5000, 2]);
    });

    await check('a zone added after the rest of the world still comes before it', async () => {
      const { zone, shipping_enabled } = await call('create_shipping_zone', {
        name: 'Germany',
        countries: ['de'],
        rates: [{ label: 'DHL', pricing: flat(700) }],
      });
      assert.deepEqual([zone.countries, zone.free_over_cents, shipping_enabled], [['DE'], null, true]);
      assert.deepEqual(await zoneNames(), ['United States', 'Germany', 'Everywhere else']);
    });

    await check('without a rest-of-world zone, a German order is refused until a zone lists Germany', async () => {
      const { now_served_by } = await call('delete_shipping_zone', { name: 'germany' });
      assert.equal(now_served_by, 'Everywhere else');
      assert.equal((await call('delete_shipping_zone', { name: 'Everywhere else' })).now_served_by, null);
      assert.match((await order('DE')).error, /does not ship to DE/);
      await call('create_shipping_zone', { name: 'Germany', countries: ['DE'], rates: [{ label: 'DHL', pricing: flat(700) }] });
      assert.deepEqual(await charged('DE'), ['DHL', 700, 1700]);
    });

    await check('shipping is free from the threshold up, and paid again once it is cleared', async () => {
      await call('update_shipping_zone', { name: 'Germany', free_over_cents: 2000 });
      const [, cost, total] = await charged('DE', { quantity: 2 });
      assert.deepEqual([cost, total], [0, 2000]);
      await call('update_shipping_zone', { name: 'Germany', free_over_cents: null });
      assert.deepEqual(await charged('DE', { quantity: 2 }), ['DHL', 700, 2700]);
    });

    await check('a renamed zone keeps its countries and rates, and answers to the new name', async () => {
      const { zone } = await call('update_shipping_zone', { name: 'GERMANY', new_name: 'DACH', countries: ['DE', 'AT', 'at'] });
      assert.deepEqual(zone, {
        name: 'DACH',
        countries: ['DE', 'AT'],
        free_over_cents: null,
        free_over: null,
        rates: [shown('DHL', 700)],
      });
      assert.deepEqual(await charged('AT'), ['DHL', 700, 1700]);
      assert.match(await refuse('update_shipping_zone', { name: 'Germany', new_name: 'X' }), /No shipping zone is called "Germany"/);
    });

    await check('saving a rate adds it, and saving the same label again changes its price', async () => {
      const added = await call('save_shipping_rate', { zone: 'DACH', label: 'Fast', pricing: flat(1900) });
      assert.deepEqual(added.zone.rates[1], shown('Fast', 1900));
      const { zone } = await call('save_shipping_rate', { zone: 'dach', label: 'fast', pricing: flat(1500) });
      assert.deepEqual(zone.rates.map((rate) => rate.label), ['DHL', 'Fast']);
      await call('save_shipping_rate', { zone: 'DACH', label: 'Fast', new_label: 'Overnight', pricing: flat(1600) });
      assert.deepEqual(await charged('DE', { label: 'Overnight' }), ['Overnight', 1600, 2600]);
      assert.match(await refuse('save_shipping_rate', { zone: 'DACH', label: 'Fast', new_label: 'Slow', pricing: flat(1) }), /no rate called "Fast".*"DHL", "Overnight"/);
      assert.equal((await call('delete_shipping_rate', { zone: 'DACH', label: 'Overnight' })).deleted, 'Overnight');
    });

    await check('a rate priced by weight charges for the band the order falls in, packaging included', async () => {
      const { zone } = await call('save_shipping_rate', {
        zone: 'DACH',
        label: 'Parcel',
        pricing: { type: 'weight', bands: [{ up_to_grams: 500, amount_cents: 400 }, { up_to_grams: 1000, amount_cents: 800 }] },
      });
      assert.equal(zone.rates[1].price, 'up to 500 g: $4.00, up to 1000 g: $8.00');
      const label = 'Parcel';
      assert.deepEqual(await charged('DE', { label }), ['Parcel', 400, 1400]);
      assert.deepEqual(await charged('DE', { label, quantity: 2 }), ['Parcel', 800, 2800]);
      assert.match((await order('DE', { label, quantity: 3 })).error, /Unknown shipping_label/);
      const packed = await call('update_shipping', { package_weight_grams: 150 });
      const { enabled, package_weight_grams, zones } = await call('get_shipping');
      assert.deepEqual(packed, { enabled, package_weight_grams, zones });
      assert.deepEqual([enabled, package_weight_grams], [true, 150]);
      assert.deepEqual(await charged('DE', { label }), ['Parcel', 800, 1800]);
    });

    await check('a rate can be read, changed and sent back as it came', async () => {
      const zone = (await call('get_shipping')).zones.find(({ name }) => name === 'DACH');
      for (const { label, pricing } of zone.rates) {
        const saved = await call('save_shipping_rate', { zone: zone.name, label, pricing });
        assert.deepEqual(saved.zone, zone);
      }
    });

    await check('a change that breaks a rule is refused with the reason, and changes nothing', async () => {
      const before = await call('get_shipping');
      const rates = [{ label: 'Post', pricing: flat(100) }];
      assert.match(await refuse('delete_shipping_zone', { name: 'Mars' }), /No shipping zone is called "Mars"\. The zones are "United States", "DACH"\./);
      assert.match(await refuse('create_shipping_zone', { name: 'Two', countries: ['AT'], rates }), /In zone "Two": Austria is already in another zone/);
      assert.match(await refuse('create_shipping_zone', { name: 'Two', countries: ['ZZ'], rates }), /In zone "Two": ZZ is not a country code/);
      assert.match(await refuse('create_shipping_zone', { name: 'dach', countries: ['FR'], rates }), /Another zone already uses this name/);
      assert.match(await refuse('update_shipping', {}), /Pass enabled/);
      assert.deepEqual(await call('get_shipping'), before);
    });

    await check('the last rate of a zone, and the last zone while shipping is on, cannot be deleted', async () => {
      await call('delete_shipping_rate', { zone: 'DACH', label: 'Parcel' });
      assert.match(await refuse('delete_shipping_rate', { zone: 'DACH', label: 'DHL' }), /"DHL" is the only rate/);
      await call('delete_shipping_zone', { name: 'United States' });
      assert.match(await refuse('delete_shipping_zone', { name: 'DACH' }), /"DACH" is the only zone/);
      assert.deepEqual(await zoneNames(), ['DACH']);
    });

    await check('a zone priced only by weight is refused while a product has no weight', async () => {
      const { products_without_weight: others } = await call('get_shipping');
      await sql("UPDATE products SET weight_grams = NULL WHERE slug = 'ship-anvil'");
      assert.equal((await call('get_shipping')).products_without_weight, others + 1);
      const pricing = { type: 'weight', bands: [{ up_to_grams: null, amount_cents: 400 }] };
      const reason = await refuse('save_shipping_rate', { zone: 'DACH', label: 'DHL', pricing });
      assert.match(reason, /Anvil.*no shipping weight/);
      await sql("UPDATE products SET weight_grams = 400 WHERE slug = 'ship-anvil'");
      assert.deepEqual((await call('get_shipping')).zones[0].rates, [shown('DHL', 700)]);
    });

    await check('with shipping off, the same order costs nothing extra', async () => {
      assert.equal((await call('update_shipping', { enabled: false })).enabled, false);
      const { error, order_public_id } = await order('DE');
      assert.equal(error, undefined);
      // The answer leaves shipping out when there is none, so check the payment it asks for.
      const [payment] = await sql(`SELECT amount_total_cents, shipping_cents FROM pending_payments WHERE public_id = '${order_public_id}'`);
      assert.deepEqual(payment, { amount_total_cents: 1000, shipping_cents: 0 });
      await call('delete_shipping_zone', { name: 'DACH' });
      assert.match(await refuse('update_shipping', { enabled: true }), /Add at least one zone/);
      assert.match(await refuse('delete_shipping_zone', { name: 'DACH' }), /There are no zones yet/);
    });

    await check('a saved setup that cannot be read is reported, blocks the order, and is not overwritten', async () => {
      await sql(BROKEN);
      const shipping = await call('get_shipping');
      assert.match(shipping.problem, /saved shipping setup cannot be used/);
      assert.deepEqual([shipping.source, shipping.zones, shipping.enabled], ['admin', undefined, undefined]);
      assert.ok((await order('US')).error);
      assert.match(await refuse('update_shipping', { enabled: false }), /Nothing was changed.*Admin → Shipping/);
      const [row] = await sql("SELECT value FROM settings WHERE key = 'shipping_config'");
      assert.equal(row.value, '{bad');
    });
  } finally {
    await sql("DELETE FROM settings WHERE key = 'shipping_config'");
    const ids = orders.map((id) => `'${id}'`).join(', ');
    await sql(`DELETE FROM pending_payments WHERE public_id IN (${ids})`);
    await sql(`DELETE FROM checkout_reservations WHERE public_id IN (${ids})`);
    await sql(`DELETE FROM order_guest_access WHERE order_public_id IN (${ids})`);
    await sql("DELETE FROM products WHERE slug = 'ship-anvil'");
  }
}
