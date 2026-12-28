import assert from 'node:assert/strict';
import { startBuiltWorker } from '../helpers/built-worker.mjs';

// Admin order mutations against the built Worker and an isolated D1 database.
// Orders are fixtures, not customer records; outbound HTTP is always blocked.

const ORIGIN = 'https://shop.test';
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

async function testStore(currency = 'usd') {
  const { mf, db } = await startBuiltWorker({
    outbound: async (request) =>
      new Response(`Blocked outbound request: ${request.method} ${request.url}`, { status: 502 }),
  });
  let cookie = '';
  const send = (path, init = {}) =>
    mf.dispatchFetch(ORIGIN + path, {
      redirect: 'manual',
      ...init,
      headers: { origin: ORIGIN, ...(cookie && { cookie }), ...init.headers },
    });
  const post = (path, fields) =>
    send(path, { method: 'POST', body: new URLSearchParams(fields) });
  const setup = await post('/admin/setup', {
    store_name: 'Task 7 Order Tests', time_zone: 'UTC',
    admin_password: 'throwaway-password', currency,
  });
  assert.equal(setup.status, 303);
  cookie = (setup.headers.get('set-cookie') ?? '').split(';')[0];

  let sequence = 0;
  const addOrder = async ({ status = 'paid', externallyRefunded = 0 } = {}) => {
    sequence++;
    const publicId = `ord_${String(sequence).padStart(10, '0')}`;
    await db.prepare(
      `INSERT INTO orders
         (public_id, provider_session_id, email, amount_total_cents, currency,
          status, payment_method, fulfillment_status, external_refunded_cents, delivery_method)
       VALUES (?, ?, 'buyer@example.com', 1500, ?, ?, 'demo', 'unfulfilled', ?, 'shipping')`,
    ).bind(publicId, `demo_session_${sequence}`, currency, status, externallyRefunded).run();
    return publicId;
  };
  const fulfillment = async (publicId) =>
    db.prepare(
      'SELECT fulfillment_status, tracking_carrier, tracking_number FROM orders WHERE public_id = ?',
    ).bind(publicId).first();
  const notices = async (publicId) =>
    db.prepare(
      `SELECT COUNT(*) AS n FROM order_notifications n
        JOIN orders o ON o.id = n.order_id
       WHERE o.public_id = ? AND n.kind = 'order-shipped'`,
    ).bind(publicId).first('n');
  const refundState = async (publicId) =>
    db.prepare('SELECT refunded_cents, status FROM orders WHERE public_id = ?').bind(publicId).first();
  const refundCount = async (publicId) =>
    db.prepare(
      `SELECT COUNT(*) AS n FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.public_id = ?`,
    ).bind(publicId).first('n');
  return { mf, post, addOrder, fulfillment, notices, refundState, refundCount };
}

console.log('\nOrder management, built Worker:');

await check('missing and unknown Admin actions never fulfill an order', async () => {
  const store = await testStore();
  try {
    for (const action of [null, '', 'not_a_real_action']) {
      const id = await store.addOrder();
      const response = await store.post(`/api/admin/orders/${id}`, {
        ...(action === null ? {} : { _action: action }),
        carrier: 'CTT', tracking_number: 'MUST-NOT-SAVE',
      });
      assert.equal(response.status, 303);
      const location = new URL(response.headers.get('location'), ORIGIN);
      assert.match(location.searchParams.get('error') ?? '', /unknown order action/i);
      assert.deepEqual(await store.fulfillment(id), {
        fulfillment_status: 'unfulfilled', tracking_carrier: null, tracking_number: null,
      });
      assert.equal(await store.notices(id), 0);
    }

    const id = await store.addOrder();
    const valid = await store.post(`/api/admin/orders/${id}`, {
      _action: 'fulfill', carrier: 'CTT', tracking_number: 'PT-TEST',
    });
    assert.equal(valid.status, 303);
    assert.doesNotMatch(valid.headers.get('location') ?? '', /error=/);
    assert.deepEqual(await store.fulfillment(id), {
      fulfillment_status: 'fulfilled', tracking_carrier: 'CTT', tracking_number: 'PT-TEST',
    });
  } finally {
    await store.mf.dispose();
  }
});

await check('only paid or partially refunded orders can be fulfilled', async () => {
  const store = await testStore();
  try {
    const cases = [
      { name: 'paid', status: 'paid', externallyRefunded: 0, allowed: true },
      { name: 'partially refunded', status: 'paid', externallyRefunded: 500, allowed: true },
      { name: 'fully refunded', status: 'refunded', externallyRefunded: 1500, allowed: false },
      { name: 'pending', status: 'pending', externallyRefunded: 0, allowed: false },
    ];
    for (const fixture of cases) {
      const id = await store.addOrder(fixture);
      const response = await store.post(`/api/admin/orders/${id}`, {
        _action: 'fulfill', carrier: 'CTT', tracking_number: `TRACK-${fixture.name}`,
      });
      assert.equal(response.status, 303);
      const location = new URL(response.headers.get('location'), ORIGIN);
      const saved = await store.fulfillment(id);
      if (fixture.allowed) {
        assert.doesNotMatch(location.search, /error=/, fixture.name);
        assert.equal(saved.fulfillment_status, 'fulfilled', fixture.name);
        assert.equal(saved.tracking_number, `TRACK-${fixture.name}`, fixture.name);
        assert.equal(await store.notices(id), 1, fixture.name);
      } else {
        assert.match(location.searchParams.get('error') ?? '', /cannot be fulfilled/i, fixture.name);
        assert.deepEqual(saved, {
          fulfillment_status: 'unfulfilled', tracking_carrier: null, tracking_number: null,
        }, fixture.name);
        assert.equal(await store.notices(id), 0, fixture.name);
      }
    }
  } finally {
    await store.mf.dispose();
  }
});

for (const fixture of [
  { code: 'usd', partial: '1.00', partialMinor: 100, remainder: '14.00', excess: '0.005' },
  { code: 'jpy', partial: '100', partialMinor: 100, remainder: '1400', excess: '0.5' },
  { code: 'kwd', partial: '0.300', partialMinor: 300, remainder: '1.200', excess: '0.0005' },
]) {
  await check(`${fixture.code.toUpperCase()} Admin refunds keep exact minor units and reject bad input`, async () => {
    const store = await testStore(fixture.code);
    try {
      const id = await store.addOrder();
      const other = await store.addOrder();
      const record = (order, amount) => store.post(`/api/admin/orders/${order}`, {
        _action: 'record_refund', amount,
      });

      const partial = await record(id, fixture.partial);
      assert.equal(partial.status, 303);
      assert.doesNotMatch(partial.headers.get('location') ?? '', /error=/);
      assert.deepEqual(await store.refundState(id), { refunded_cents: fixture.partialMinor, status: 'paid' });
      assert.deepEqual(await store.refundState(other), { refunded_cents: 0, status: 'paid' });

      const replay = await record(id, fixture.partial);
      assert.match(new URL(replay.headers.get('location'), ORIGIN).searchParams.get('error') ?? '', /already recorded/);
      assert.deepEqual(await store.refundState(id), { refunded_cents: fixture.partialMinor, status: 'paid' });
      assert.equal(await store.refundCount(id), 1);

      const remainder = await record(id, fixture.remainder);
      assert.doesNotMatch(remainder.headers.get('location') ?? '', /error=/);
      assert.deepEqual(await store.refundState(id), { refunded_cents: 1500, status: 'refunded' });
      assert.equal(await store.refundCount(id), 2);

      const invalidId = await store.addOrder();
      for (const amount of ['0', '-1', 'not-a-number', fixture.excess]) {
        const invalid = await record(invalidId, amount);
        assert.equal(invalid.status, 303);
        assert.ok(new URL(invalid.headers.get('location'), ORIGIN).searchParams.get('error'), amount);
        assert.deepEqual(await store.refundState(invalidId), { refunded_cents: 0, status: 'paid' }, amount);
        assert.equal(await store.refundCount(invalidId), 0, amount);
      }
      const over = await record(invalidId, '999999');
      assert.match(new URL(over.headers.get('location'), ORIGIN).searchParams.get('error') ?? '', /more than/);
      assert.deepEqual(await store.refundState(invalidId), { refunded_cents: 0, status: 'paid' });
    } finally {
      await store.mf.dispose();
    }
  });
}

if (failures > 0) {
  console.error(`\n${failures} order management check(s) failed`);
  process.exit(1);
}
console.log('\nOrder management integration checks passed');
