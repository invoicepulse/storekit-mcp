import assert from 'node:assert/strict';
import { Response } from 'miniflare';

export default async function orders({ call, refuse, sql, adminPage, adminForm, onRequest, storeUrl, check }) {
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
    assert.deepEqual(shipped, { fulfilled: id, reference: id.slice(4), customer_email: 'not_sent' });
    assert.deepEqual(await stored(id), { fulfillment_status: 'fulfilled', tracking_carrier: 'CTT', tracking_number: 'PT1' });
    // The notice goes through the same queue Admin uses.
    const [notice] = await sql(`SELECT n.kind FROM order_notifications n JOIN orders o ON o.id = n.order_id WHERE o.public_id = '${id}'`);
    assert.equal(notice.kind, 'order-shipped');
  });

  await check('the answer says what really happened to the email', async () => {
    await adminPage('/admin'); // The first visit sets the admin password, which has to be kept.
    const before = await sql('SELECT key, value FROM settings');
    const ship = async (id, tracking_number) => (await call('fulfill_order', { id, tracking_number })).customer_email;
    // Email as a merchant sets it up, with a key made up here.
    const email = { _action: 'save_email', email_provider: 'resend', email_from: 'shop@example.com' };
    await adminForm('/admin/settings', { ...email, email_enabled: '1', 'secret:resend_api_key': ['re', 'example'].join('_') });
    const emails = [];
    let working = true;
    onRequest(async (request) => {
      if (!working) return new Response('down', { status: 500 });
      emails.push(await request.json());
      return Response.json({ id: 'email' });
    });
    try {
      // Until a shopper has visited, the store does not know its own address for the link.
      await sql("DELETE FROM settings WHERE key = 'store_url'");
      const id = await add(3, { payment_method: 'stripe' });
      assert.equal(await ship(id), 'queued');
      assert.equal(emails.length, 0);

      await sql(`INSERT INTO settings (key, value) VALUES ('store_url', '${storeUrl}')`);
      assert.equal(await ship(id, 'PT3'), 'sent');
      assert.deepEqual(emails.map(({ to }) => to), [['ana@example.com']]);
      assert.match(emails[0].text, /PT3/);

      // An order gets one such email, so a tracking number added later is not sent.
      assert.equal(await ship(id, 'PT33'), 'sent_before');
      assert.equal(emails.length, 1);

      working = false;
      assert.equal(await ship(await add(4, { payment_method: 'stripe' })), 'queued');

      await adminForm('/admin/settings', { ...email, email_enabled: '0' });
      const missed = await add(5, { payment_method: 'stripe' });
      assert.equal(await ship(missed), 'not_sent');
      // Turning email on later does not bring that one back.
      working = true;
      await adminForm('/admin/settings', { ...email, email_enabled: '1' });
      assert.equal(await ship(missed, 'PT5'), 'not_sent');
      assert.equal(emails.length, 1);
    } finally {
      onRequest(null);
      await sql('DELETE FROM settings');
      for (const { key, value } of before) {
        await sql(`INSERT INTO settings (key, value) VALUES ('${key}', '${value.replaceAll("'", "''")}')`);
      }
    }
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

  await check('unpaid and fully refunded orders cannot be fulfilled, but a partial refund can', async () => {
    for (const [n, extra] of [
      [6, { status: 'pending' }],
      [7, { status: 'refunded', external_refunded_cents: 1500 }],
    ]) {
      const id = await add(n, extra);
      assert.match(await refuse('fulfill_order', { id, tracking_number: `BLOCK-${n}` }), /cannot be fulfilled/);
      assert.equal((await stored(id)).fulfillment_status, 'unfulfilled');
      assert.equal((await stored(id)).tracking_number, null);
      const [notice] = await sql(`SELECT COUNT(*) AS n FROM order_notifications n JOIN orders o ON o.id = n.order_id WHERE o.public_id = '${id}' AND n.kind = 'order-shipped'`);
      assert.equal(notice.n, 0);
    }
    const partial = await add(8, { external_refunded_cents: 500 });
    assert.equal((await call('fulfill_order', { id: partial, tracking_number: 'PARTIAL-OK' })).fulfilled, partial);
    assert.equal((await stored(partial)).fulfillment_status, 'fulfilled');
  });

  await sql("DELETE FROM shipping_labels; DELETE FROM order_notifications; DELETE FROM orders WHERE public_id LIKE 'ord_shp%'");
}
