import assert from 'node:assert/strict';

export default async function orders({ call, refuse, sql, check }) {
  const add = async (n, extra = {}) => {
    const row = { public_id: `ord_shp000000${n}`, amount_total_cents: 1500, currency: 'usd', status: 'paid', email: 'ana@example.com', payment_method: 'demo', ...extra };
    await sql(`INSERT INTO orders (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map((v) => (typeof v === 'number' ? v : `'${v}'`)).join(', ')})`);
    return row.public_id;
  };
  const stored = async (id) => (await sql(`SELECT fulfillment_status, tracking_carrier, tracking_number FROM orders WHERE public_id = '${id}'`))[0];

  await check('marking an order shipped saves the tracking, and says if the customer hears about it', async () => {
    const id = await add(1);
    const shipped = await call('fulfill_order', { id, carrier: ' CTT ', tracking_number: 'PT1' });
    // A demo order's customer is never emailed.
    assert.deepEqual(shipped, { fulfilled: id, reference: id.slice(4), customer_emailed: false });
    assert.deepEqual(await stored(id), { fulfillment_status: 'fulfilled', tracking_carrier: 'CTT', tracking_number: 'PT1' });
    // The notice goes through the same queue Admin uses.
    const [notice] = await sql(`SELECT n.kind FROM order_notifications n JOIN orders o ON o.id = n.order_id WHERE o.public_id = '${id}'`);
    assert.equal(notice.kind, 'order-shipped');
  });

  await check('an order whose label is being bought is refused, and stays as it was', async () => {
    const id = await add(2);
    await sql(`INSERT INTO shipping_labels (order_id, status, shipment_id) SELECT id, 'purchasing', 'shp_1' FROM orders WHERE public_id = '${id}'`);
    assert.match(await refuse('fulfill_order', { id, tracking_number: 'PT2' }), /label purchase in progress/);
    assert.notEqual((await stored(id)).fulfillment_status, 'fulfilled');
  });

  await check('an order that is not there is refused', async () => {
    assert.match(await refuse('fulfill_order', { id: '5' }), /Numeric row IDs/);
    assert.match(await refuse('fulfill_order', { id: 'ord_0000000000' }), /No order/);
    assert.match(await refuse('fulfill_order', { id: 'nonsense' }), /No order/);
  });

  await sql("DELETE FROM shipping_labels; DELETE FROM order_notifications; DELETE FROM orders WHERE public_id LIKE 'ord_shp%'");
}
