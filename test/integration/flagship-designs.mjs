import assert from 'node:assert/strict';
import { startTestStore, TEST_ORIGIN } from '../helpers/integration-store.mjs';

const attr = (tag, name) => tag?.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const forms = (html) =>
  [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(([html]) => ({
    tag: html.slice(0, html.indexOf('>') + 1),
    html,
  }));
const hiddenFields = (formHtml) => {
  const fields = {};
  for (const [tag] of formHtml.matchAll(/<input\b[^>]*>/g)) {
    if (attr(tag, 'type') === 'hidden' && attr(tag, 'name')) {
      fields[attr(tag, 'name')] = attr(tag, 'value') ?? '';
    }
  }
  return fields;
};

// One built Worker per design. The helper isolates D1 and blocks external services.
for (const design of ['stillwell', 'tutti', 'pantry', 'bloom', 'terrain', 'paperhouse', 'gallery', 'singular']) {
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
    const singleHome = await html('/');
    assert.ok(singleHome.includes('/products/' + product.slug));
    if (design === 'tutti') {
      // Sparse catalog: one product renders as a card without the two-product hero.
      assert.doesNotMatch(singleHome, /<section[^>]*class="[^"]*\btutti-cat-hero\b/);
    }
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

    {
      const addedSecond = await post('/api/admin/products', {
        name: 'Test tote', description: 'A second isolated fixture', price: '20.00', stock: '3', active: 'on', currency: 'usd',
      });
      assert.equal(addedSecond.status, 303);
      const second = await db.prepare('SELECT * FROM products WHERE name = ?').bind('Test tote').first();
      assert.ok(second);
      const twoHome = await html('/');
      const sortedHome = await html('/products?sort=price&dir=asc');
      if (design === 'singular') {
        assert.match(singleHome, /class="singular-stage"/);
        assert.match(twoHome, /class="singular-stage"/);
        assert.doesNotMatch(sortedHome, /class="singular-stage"/);
      }
      if (design === 'tutti') {
        assert.doesNotMatch(sortedHome, /class="tutti-cat-hero"/);
        const hero = twoHome.match(/<section[^>]*class="[^"]*\btutti-cat-hero\b[^"]*"[\s\S]*?<\/section>/)?.[0];
        assert.ok(hero, 'two-product Dotparade home renders the hero section');
        assert.match(hero, /tutti-cat-hero-name/);
        assert.ok(
          [product, second].some((item) => hero.includes('/products/' + item.slug)),
          'Dotparade hero features one of the two products',
        );
      }
      for (const item of [product, second]) {
        assert.ok(twoHome.includes('/products/' + item.slug), `${design} home links to ${item.name}`);
        assert.ok(sortedHome.includes('/products/' + item.slug), `${design} sorted catalog links to ${item.name}`);
        assert.ok(twoHome.includes(item.name), `${design} home shows ${item.name}`);
      }
    }

    // Drive buy-now from the rendered purchase form rather than hardcoded endpoints/IDs.
    const purchaseForm = forms(page).find((f) => /\bdata-options-form\b/.test(f.tag));
    assert.ok(purchaseForm, 'detail page renders the options purchase form');
    const purchaseInputs = [...purchaseForm.html.matchAll(/<input\b[^>]*>/g)].map(([tag]) => tag);
    const productId = attr(purchaseInputs.find((tag) => attr(tag, 'name') === 'product_id'), 'value');
    assert.ok(productId?.startsWith('prod_'), 'purchase form supplies a public product id');
    const variantInputs = purchaseInputs.filter((tag) => attr(tag, 'name') === 'variant_id');
    const availableVariants = variantInputs.filter((tag) => !/\sdisabled(\s|=|>)/.test(tag));
    assert.deepEqual(availableVariants.map((tag) => attr(tag, 'value')), ['var_0123456789']);
    const chosenVariant =
      availableVariants.find((tag) => /\schecked(\s|=|>)/.test(tag)) ?? availableVariants[0];
    const variantId = attr(chosenVariant, 'value');
    const buyNowButton = [...purchaseForm.html.matchAll(/<button\b[^>]*>/g)]
      .map(([tag]) => tag)
      .find((tag) => attr(tag, 'formaction'));
    const buyNowAction = attr(buyNowButton, 'formaction');
    assert.ok(buyNowAction, 'purchase form supplies a buy-now action');

    const expressUrl = new URL(buyNowAction, TEST_ORIGIN);
    expressUrl.searchParams.set('product_id', productId);
    expressUrl.searchParams.set('variant_id', variantId);
    const expressRes = await send(expressUrl.pathname + expressUrl.search);
    assert.equal(expressRes.status, 200);
    const expressHtml = await expressRes.text();
    const demoForm = forms(expressHtml).find((f) =>
      [...f.html.matchAll(/<input\b[^>]*>/g)]
        .some(([tag]) => attr(tag, 'name') === 'method' && attr(tag, 'value') === 'demo'),
    );
    assert.ok(demoForm, 'express checkout renders a demo payment form');
    const checkoutAction = attr(demoForm.tag, 'action');
    const checkoutFields = hiddenFields(demoForm.html);
    assert.ok(checkoutAction, 'demo payment form supplies a checkout action');
    assert.equal(checkoutFields.product_id, productId);
    assert.equal(checkoutFields.variant_id, variantId);

    let payment = await post(checkoutAction, checkoutFields);
    if (payment.status === 307 || payment.status === 308) {
      const next = new URL(payment.headers.get('location'), TEST_ORIGIN);
      payment = await post(next.pathname + next.search, checkoutFields);
    }
    assert.equal(payment.status, 303);
    const pay = new URL(payment.headers.get('location'), TEST_ORIGIN).pathname;
    assert.match(pay, /^\/pay\/otk_/);
    const paid = await post(pay, { outcome: 'approve', email: 'buyer@example.com' });
    assert.equal(paid.status, 303);
    assert.match(await html(new URL(paid.headers.get('location'), TEST_ORIGIN).pathname), /Your order is confirmed/);
    assert.match(await html(detail), /Sold out/i);
    assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
    console.log(design, 'switch, empty, sparse/single item, two-item hero (where applicable), variants, form-derived demo payment and sold-out checks passed');
  } finally {
    await mf.dispose();
  }
}
