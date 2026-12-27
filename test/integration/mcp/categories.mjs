import assert from 'node:assert/strict';

export default async function categories({ call, refuse, page, sql, log, check }) {
  let clothing;
  let hats;

  await check('a new category gets a page shoppers can open', async () => {
    clothing = await call('create_category', { name: 'Clothing & Co' });
    assert.match(clothing.id, /^cat_/);
    assert.equal(clothing.slug, 'clothing-co');
    assert.equal(clothing.parent_id, null);
    const { status, html } = await page(clothing.url);
    assert.equal(status, 200);
    assert.match(html, /Clothing &amp; Co/);
  });

  await check('a sub-category sits under its parent in the list', async () => {
    hats = await call('create_category', { name: 'Hats', parent_id: 'clothing-co' });
    assert.equal(hats.parent_id, clothing.id);
    const { categories } = await call('list_categories');
    const [parent, child] = categories.filter((c) => [clothing.id, hats.id].includes(c.id));
    assert.deepEqual([parent.name, parent.depth], ['Clothing & Co', 0]);
    assert.deepEqual([child.name, child.depth, child.parent_id], ['Hats', 1, clothing.id]);
  });

  await check('a rename keeps the address, and shows on the storefront', async () => {
    const renamed = await call('update_category', { id: hats.id, name: 'Headwear' });
    assert.deepEqual([renamed.slug, renamed.parent_id], ['hats', clothing.id]);
    assert.match((await page('/categories/hats')).html, /Headwear/);
  });

  await check('the same rules as Admin apply', async () => {
    assert.match(await refuse('create_category', { name: '   ' }), /Name is required/);
    assert.match(await refuse('update_category', { id: clothing.id, parent_id: hats.id }), /cannot be moved under itself/);
    assert.match(await refuse('create_category', { name: 'Lost', parent_id: 'cat_0000000000' }), /No category/);
    assert.match(await refuse('delete_category', { id: '1' }), /Numeric row IDs/);
    const copy = await call('create_category', { name: 'Hats' });
    assert.equal(copy.slug, 'hats-2');
    await call('delete_category', { id: copy.id });
  });

  await check('each change clears the storefront cache through its own entrypoint', async () => {
    // Local Wrangler has no cache to clear, so the attempt itself is what can be seen:
    // the default entrypoint logs it, and OperatorService logs nothing.
    assert.match(log(), /"event":"workers_cache_purge_failed","mode":"tags"/);
    assert.doesNotMatch(log(), /operator_purge_failed/);
  });

  await check('deleting one leaves its products and moves its sub-categories up', async () => {
    await sql("INSERT INTO products (name, slug, price_cents, stock, public_id) VALUES ('Cap', 'cap', 900, 3, 'prod_cat0000001')");
    await sql("INSERT INTO product_categories (product_id, category_id) SELECT p.id, c.id FROM products p, categories c WHERE p.slug = 'cap' AND c.slug = 'clothing-co'");
    const gone = await call('delete_category', { id: clothing.id });
    assert.deepEqual([gone.deleted, gone.moved_up, gone.products_unlinked], [clothing.id, ['Headwear'], 1]);
    assert.equal((await page('/categories/clothing-co')).status, 404);
    assert.equal((await page('/products/cap')).status, 200);
    const { categories } = await call('list_categories');
    assert.equal(categories.find((c) => c.id === hats.id).parent_id, null);
  });
}
