import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { startBuiltWorker, TEST_ADMIN_SETUP_TOKEN } from '../helpers/built-worker.mjs';

// One store per currency, driven over HTTP against the built Worker: set it up, price a
// product in Admin, read the price back everywhere a shopper sees it, then pay. Stripe is
// played by this file, so the test reads the exact amounts the store sent.
//
// Every expected amount is written out by hand. Using our own money helpers here would
// only prove that they agree with themselves.

const ORIGIN = 'https://shop.test';
const NBSP = '\u00a0'; // Intl puts this after a code such as KWD
const BUYER = { email: 'buyer@example.com', name: 'Test Buyer', line1: '1 Test Street', city: 'Testville', state: 'CA', postal: '90001', country: 'US' };

/**
 * `total` is two of the product with standard shipping, `cart` one and two of it with the
 * add-on. `plain` and `plainTotal` have no currency sign, as in the edit and refund forms,
 * the page's structured data and the order export.
 */
const STORES = [
  {
    code: 'usd', typed: '19.99', extraTyped: '0.50',
    unit: 1999, withExtra: 2049, standard: 500, express: 1500,
    price: '$19.99', major: 19.99, plain: '19.99', extraPrice: '$0.50', total: '$44.98', plainTotal: '44.98', cart: ['$20.49', '$40.98'], symbol: '$',
  },
  {
    code: 'jpy', typed: '1000', extraTyped: '50',
    unit: 1000, withExtra: 1050, standard: 500, express: 1500,
    price: '¥1,000', major: 1000, plain: '1000', extraPrice: '¥50', total: '¥2,500', plainTotal: '2500', cart: ['¥1,050', '¥2,100'], symbol: '¥',
  },
  {
    code: 'kwd', typed: '5.120', extraTyped: '0.500',
    unit: 5120, withExtra: 5620, standard: 5000, express: 15_000,
    price: `KWD${NBSP}5.120`, major: 5.12, plain: '5.120', extraPrice: `KWD${NBSP}0.500`, total: `KWD${NBSP}15.240`, plainTotal: '15.240', cart: [`KWD${NBSP}5.620`, `KWD${NBSP}11.240`], symbol: `KWD${NBSP}`,
  },
  {
    // Node's Intl gives the rupiah no decimals but Stripe counts two, so trusting Intl
    // here would charge a 50,000 IDR product as 500.
    code: 'idr', typed: '50000', extraTyped: '500',
    unit: 5_000_000, withExtra: 5_050_000, standard: 5_000_000, express: 15_000_000,
    price: `IDR${NBSP}50,000`, major: 50_000, plain: '50000.00', extraPrice: `IDR${NBSP}500`, total: `IDR${NBSP}150,000`, plainTotal: '150000.00', cart: [`IDR${NBSP}50,500`, `IDR${NBSP}101,000`], symbol: `IDR${NBSP}`,
  },
];

let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures++;
    console.error(`  ✗ ${name}\n    ${err.message}`);
  }
};

/** What a visitor reads: no scripts, styles or tags. */
const visibleText = (html) =>
  html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/[ \n\t]+/g, ' ');

/** Every amount in a text, such as "$19.99" or "KWD 5.120". */
const amountsIn = (text) => text.match(/(?:\p{Sc}|\b[A-Z]{3}\u00a0)\d[\d.,]*\d|(?:\p{Sc}|\b[A-Z]{3}\u00a0)\d/gu) ?? [];

function assertPrices(text, expected, symbol) {
  const amounts = amountsIn(text);
  for (const amount of expected) {
    assert.ok(amounts.includes(amount), `expected ${amount}, found: ${amounts.join(' | ') || 'no amounts'}`);
  }
  const foreign = amounts.filter((amount) => !amount.startsWith(symbol));
  assert.deepEqual(foreign, [], 'amounts in another currency');
}

/** Stripe's side of the exchange: remembers each session it is asked for. */
function fakeStripe() {
  const sessions = [];
  const unexpected = [];
  const outbound = async (request) => {
    if (request.method !== 'POST' || request.url !== 'https://api.stripe.com/v1/checkout/sessions') {
      unexpected.push(`${request.method} ${request.url}`);
      return new Response('blocked by the test', { status: 502 });
    }
    const form = new URLSearchParams(await request.text());
    const id = ['cs', 'test', sessions.length + 1].join('_');
    sessions.push({ id, form });
    return Response.json({
      id,
      object: 'checkout.session',
      url: `https://checkout.stripe.com/c/pay/${id}`,
      currency: form.get('line_items[0][price_data][currency]'),
    });
  };
  return { sessions, unexpected, outbound };
}

/** The first line and both shipping rates of a session, as Stripe received them. */
function sessionAmounts(form) {
  const rate = (i) => `shipping_options[${i}][shipping_rate_data]`;
  return {
    currency: form.get('line_items[0][price_data][currency]'),
    unit_amount: form.get('line_items[0][price_data][unit_amount]'),
    quantity: form.get('line_items[0][quantity]'),
    lines: [...form.keys()].filter((key) => /^line_items\[\d+\]\[quantity\]$/.test(key)).length,
    shipping: [0, 1].map((i) => [
      form.get(`${rate(i)}[display_name]`),
      form.get(`${rate(i)}[fixed_amount][amount]`),
      form.get(`${rate(i)}[fixed_amount][currency]`),
    ]),
  };
}

const expectedSession = (store, unit, quantity) => ({
  currency: store.code,
  unit_amount: String(unit),
  quantity: String(quantity),
  lines: 1,
  shipping: [
    ['Standard', String(store.standard), store.code],
    ['Express', String(store.express), store.code],
  ],
});

async function runStore(store) {
  const stripe = fakeStripe();
  const { mf, db } = await startBuiltWorker({ outbound: stripe.outbound });
  // Made up here, and assembled so that no secret scanner mistakes them for real keys.
  const stripeKey = ['sk', 'test', 'example'].join('_');
  const webhookSecret = ['whsec', 'example'].join('_');
  let cookie = '';

  const send = (path, init = {}) =>
    mf.dispatchFetch(ORIGIN + path, {
      redirect: 'manual',
      ...init,
      headers: { origin: ORIGIN, ...(cookie && { cookie }), ...init.headers },
    });
  const post = (path, fields, headers) =>
    send(path, { method: 'POST', body: new URLSearchParams(fields), headers });
  const postJson = (path, body) =>
    send(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  const page = async (path) => {
    const res = await send(path);
    const body = await res.text();
    assert.equal(res.status, 200, `GET ${path} answered ${res.status}: ${body.slice(0, 200)}`);
    return body;
  };
  const saveSettings = (fields) => post('/admin/settings', fields, { 'x-requested-with': 'fetch' });
  const savedCurrency = () =>
    db.prepare("SELECT value FROM settings WHERE key = 'currency'").first('value');

  try {
    await check('the setup wizard saves the currency', async () => {
      const res = await post('/admin/setup', {
        store_name: 'Test Store', time_zone: 'UTC', admin_password: 'throwaway-password',
        setup_token: TEST_ADMIN_SETUP_TOKEN, currency: store.code,
      });
      assert.equal(res.status, 303, await res.text());
      cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
      assert.match(cookie, /^admin_session=./);
      // The default currency needs no row.
      assert.equal((await savedCurrency()) ?? 'usd', store.code);
      assert.match(await page('/llms.txt'), new RegExp(`All prices are in ${store.code.toUpperCase()}\\.`));
    });

    // The currency form posts like a plain form, without the header saveSettings() adds.
    const submitCurrency = (code) => post('/admin/settings', { _action: 'save_currency', currency: code });

    await check('the currency can change while the store is empty', async () => {
      const zone = { name: 'US', countries: ['US'], freeOverCents: null, rates: [{ label: 'Post', pricing: { type: 'flat', amountCents: 500 } }] };
      await db
        .prepare("INSERT INTO settings (key, value) VALUES ('shipping_config', ?)")
        .bind(JSON.stringify({ schema: 3, revision: 1, enabled: true, packageWeightGrams: 0, zones: [zone] }))
        .run();
      for (const code of ['eur', store.code]) {
        const res = await submitCurrency(code);
        assert.equal(res.status, 303, await res.text());
        assert.equal(await savedCurrency(), code);
        const flash = res.headers.getSetCookie().find((line) => line.startsWith('flash=')).split(';')[0];
        const settings = await send('/admin/settings', { headers: { cookie: `${cookie}; ${flash}` } });
        assert.match(await settings.text(), /shipping rates kept the same numbers/);
        assert.match(await page('/llms.txt'), new RegExp(`All prices are in ${code.toUpperCase()}\\.`));
      }
      // Back to the default rates, which the rest of this test expects.
      await db.prepare("DELETE FROM settings WHERE key = 'shipping_config'").run();
    });

    let product;
    await check(`Admin stores ${store.typed} as ${store.unit}`, async () => {
      const fields = {
        name: 'Test Mug', description: 'A mug.', price: store.typed, stock: '20',
        active: 'on', requires_shipping: 'on', currency: store.code,
      };
      const created = await post('/api/admin/products', fields);
      assert.equal(created.headers.get('location'), '/admin/products');
      product = await db.prepare('SELECT * FROM products').first();
      // Saving the edit form again, now with an add-on, must not move the price.
      const editPath = `/admin/products/${product.public_id}/edit`;
      const form = await page(editPath);
      const shown = form.match(/<input[^>]*\bname="price"[^>]*>/)?.[0].match(/\bvalue="([^"]*)"/)?.[1];
      assert.equal(shown, store.plain, 'price shown in the edit form');
      const edited = await post(`/api/admin${editPath.slice('/admin'.length, -'/edit'.length)}`, {
        ...fields, price: shown, e_id: '', e_label: 'Gift wrap', e_price: store.extraTyped,
      });
      assert.doesNotMatch(edited.headers.get('location') ?? '', /error=/);
      product = await db.prepare('SELECT * FROM products').first();
      assert.deepEqual([product.price_cents, product.currency], [store.unit, store.code]);
      const extra = await db.prepare('SELECT * FROM product_extras').first();
      assert.equal(extra.price_delta_cents, store.withExtra - store.unit);
      product.extraId = extra.public_id;
    });

    await check('the currency is refused once there are products', async () => {
      const res = await submitCurrency('eur');
      assert.equal(res.status, 200, 'the page comes back with the reason on it');
      assert.match(visibleText(await res.text()), new RegExp(`products priced in .*\\(${store.code.toUpperCase()}\\)`));
      assert.equal(await savedCurrency(), store.code);
    });

    await check(`the catalog, product page and llms.txt show ${store.price}`, async () => {
      assertPrices(visibleText(await page('/')), [store.price], store.symbol);
      const html = await page(`/products/${product.slug}`);
      assertPrices(visibleText(html), [store.price, store.extraPrice], store.symbol);
      assertPrices(await page('/llms.txt'), [store.price], store.symbol);

      const blocks = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)];
      const offers = blocks.map(([, json]) => JSON.parse(json)).find((block) => block.offers)?.offers;
      assert.deepEqual([offers?.price, offers?.priceCurrency], [store.plain, store.code.toUpperCase()], 'JSON-LD');
    });

    await check('the catalog API gives the same price', async () => {
      const price = { amount: store.major, cents: store.unit, currency: store.code.toUpperCase() };
      const list = JSON.parse(await page('/api/products'));
      assert.deepEqual(list.products.map((p) => p.price), [price]);
      assert.deepEqual(JSON.parse(await page(`/api/products/${product.slug}`)).price, price);
    });

    await check('Stripe is saved in Admin and offered at checkout', async () => {
      const res = await saveSettings({
        _action: 'save_stripe',
        'secret:stripe_secret_key': stripeKey,
        'secret:stripe_webhook_secret': webhookSecret,
      });
      assert.equal(res.status, 204, await res.text());
      assert.equal(JSON.parse(await page('/api/checkout')).default, 'stripe');
    });

    const items = [{ product_id: product?.public_id, quantity: 2 }];
    let session;
    await check(`Stripe is asked for 2 at ${store.unit} ${store.code}, shipping ${store.standard}`, async () => {
      const res = await postJson('/api/checkout', { items, method: 'stripe', ship_country: 'US' });
      const body = await res.json();
      assert.equal(res.status, 200, JSON.stringify(body));
      assert.equal(stripe.sessions.length, 1);
      session = stripe.sessions[0];
      assert.equal(body.checkout_url, `https://checkout.stripe.com/c/pay/${session.id}`);
      assert.deepEqual([body.currency, body.subtotal_cents], [store.code.toUpperCase(), store.unit * 2]);
      assert.deepEqual(sessionAmounts(session.form), expectedSession(store, store.unit, 2));
      const status = JSON.parse(await page(new URL(body.order_status_url).pathname));
      assert.deepEqual([status.status, status.currency], ['confirming', store.code.toUpperCase()]);
      assert.equal(status.items[0].price_cents, store.unit);
    });

    await check(`the cart with an add-on shows ${store.cart[0]} and asks Stripe for ${store.withExtra}`, async () => {
      let cart = '';
      for (let click = 0; click < 2; click++) {
        const fields = { _action: 'add', product_id: product.public_id, extra: product.extraId };
        const added = await post('/api/cart', fields, { cookie: cart });
        cart = added.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ');
      }
      for (const path of ['/cart', '/partials/cart']) {
        const html = await (await send(path, { headers: { cookie: cart } })).text();
        assertPrices(visibleText(html), store.cart, store.symbol);
      }
      const res = await post('/api/checkout', { method: 'stripe', country: 'US' }, { cookie: cart });
      const latest = stripe.sessions.at(-1);
      assert.equal(res.headers.get('location'), `https://checkout.stripe.com/c/pay/${latest.id}`);
      assert.deepEqual(sessionAmounts(latest.form), expectedSession(store, store.withExtra, 2));
    });

    await check(`a paid Stripe webhook records an order for ${store.total}`, async () => {
      // Stripe adds up what it was sent, so the total comes from the captured request.
      const sent = sessionAmounts(session.form);
      const shipping = Number(sent.shipping[0][1]);
      const payload = JSON.stringify({
        id: 'evt_test', object: 'event', type: 'checkout.session.completed',
        data: {
          object: {
            id: session.id, object: 'checkout.session', mode: 'payment', payment_status: 'paid',
            payment_intent: 'pi_test', currency: sent.currency,
            amount_total: Number(sent.unit_amount) * Number(sent.quantity) + shipping,
            total_details: { amount_shipping: shipping, amount_discount: 0, amount_tax: 0 },
            shipping_cost: { shipping_rate: { display_name: 'Standard', metadata: { delivery: 'shipping' } } },
            customer_details: { email: BUYER.email },
            metadata: {
              public_id: session.form.get('metadata[public_id]'),
              reservation_id: session.form.get('metadata[reservation_id]'),
            },
          },
        },
      });
      const time = Math.floor(Date.now() / 1000);
      const signature = createHmac('sha256', webhookSecret).update(`${time}.${payload}`).digest('hex');
      const res = await send('/api/webhook/stripe', {
        method: 'POST', body: payload,
        headers: { 'content-type': 'application/json', 'stripe-signature': `t=${time},v1=${signature}` },
      });
      assert.equal(res.status, 200, await res.text());

      const publicId = session.form.get('metadata[public_id]');
      const orderPage = new URL(session.form.get('success_url')).pathname;
      for (const path of [orderPage, `/admin/orders/${publicId}`, '/admin/orders']) {
        assertPrices(visibleText(await page(path)), [store.total], store.symbol);
      }
      assert.match(visibleText(await page(orderPage)), new RegExp(`Total: ${store.total.replace(/[$.]/g, '\\$&')}`));
    });

    await check(`a refund typed as ${store.plain} is recorded and exported as ${store.price}`, async () => {
      const publicId = session.form.get('metadata[public_id]');
      const res = await post(`/api/admin/orders/${publicId}`, { _action: 'record_refund', amount: store.plain });
      assert.doesNotMatch(res.headers.get('location') ?? '', /error=/);
      const refunded = await db
        .prepare('SELECT refunded_cents FROM orders WHERE public_id = ?')
        .bind(publicId)
        .first('refunded_cents');
      assert.equal(refunded, store.unit);
      assertPrices(visibleText(await page(`/admin/orders/${publicId}`)), [store.price, store.total], store.symbol);
      const [, row] = (await page('/admin/orders/export.csv')).split('\r\n');
      const cells = row.split(',');
      assert.deepEqual([cells[9], cells[10], cells[13]], [store.plainTotal, store.code.toUpperCase(), store.plain]);
    });

    await check(`demo checkout ends in an order for ${store.total}`, async () => {
      const res = await postJson('/api/checkout', { items, method: 'demo', ship_to: BUYER });
      const body = await res.json();
      assert.equal(res.status, 200, JSON.stringify(body));
      const payPath = new URL(body.checkout_url).pathname;
      assert.match(payPath, /^\/pay\//);
      const pay = visibleText(await page(payPath));
      assertPrices(pay, [store.total], store.symbol);
      assert.ok(pay.includes(`Pay ${store.total}`), 'the pay button names the total');

      const paid = await post(payPath, { outcome: 'approve', email: BUYER.email });
      const orderPath = paid.headers.get('location');
      assert.match(orderPath ?? '', /^\/order\//, `paying answered ${paid.status}`);
      const order = visibleText(await page(orderPath));
      assertPrices(order, [store.total], store.symbol);
      assert.ok(order.includes(`Total: ${store.total}`));
    });

    await check('the currency is refused once there are orders', async () => {
      const res = await saveSettings({ _action: 'save_currency', currency: 'eur' });
      assert.equal(res.status, 400);
      assert.match(await res.text(), new RegExp(`taken orders in .*\\(${store.code.toUpperCase()}\\)`));
      assert.equal(await savedCurrency(), store.code);
    });

    await check('nothing else was requested from the internet', () => {
      assert.deepEqual(stripe.unexpected, []);
    });
  } finally {
    await mf.dispose();
  }
}

/** A stranger can place demo orders for free, so they must not decide the currency. */
async function runDemoOrderStore() {
  const { mf, db } = await startBuiltWorker({ outbound: fakeStripe().outbound });
  let cookie = '';
  const send = (path, init = {}) =>
    mf.dispatchFetch(ORIGIN + path, { redirect: 'manual', ...init, headers: { origin: ORIGIN, ...(cookie && { cookie }), ...init.headers } });
  const post = (path, fields) => send(path, { method: 'POST', body: new URLSearchParams(fields) });
  try {
    await check('a visitor\'s demo order does not lock the currency for good', async () => {
      const setup = await post('/admin/setup', {
        store_name: 'Test Store', time_zone: 'UTC', admin_password: 'throwaway-password',
        setup_token: TEST_ADMIN_SETUP_TOKEN, currency: 'usd', seed_demo: 'on',
      });
      const checkout = await send('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method: 'demo', items: [{ slug: 'canvas-tote-bag', quantity: 1 }], ship_to: BUYER }),
      });
      const paid = await post(new URL((await checkout.json()).checkout_url).pathname, { outcome: 'approve', email: BUYER.email });

      cookie = (setup.headers.get('set-cookie') ?? '').split(';')[0];
      const { results } = await db.prepare('SELECT public_id FROM products').all();
      for (const { public_id } of results) {
        const deleted = await post(`/api/admin/products/${public_id}`, { _action: 'delete' });
        assert.equal(deleted.status, 303, `deleting ${public_id}: ${(await deleted.text()).slice(0, 120)}`);
      }
      assert.equal((await post('/admin/settings', { _action: 'save_currency', currency: 'jpy' })).status, 303);
      assert.equal(await db.prepare("SELECT value FROM settings WHERE key = 'currency'").first('value'), 'jpy');
      // The order keeps its line and its own currency.
      const order = visibleText(await (await send(paid.headers.get('location'))).text());
      assert.ok(order.includes('Canvas Tote Bag'));
      assertPrices(order, ['$24.00'], '$');
    });
  } finally {
    await mf.dispose();
  }
}

console.log('\nDemo store, built Worker:');
await runDemoOrderStore();
for (const store of STORES) {
  console.log(`\n${store.code.toUpperCase()} store, built Worker:`);
  await runStore(store);
}

if (failures > 0) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nCurrency end-to-end checks passed');
