import assert from 'node:assert/strict';

export default async function pages({ call, refuse, page, sql, check }) {
  const listed = async () => (await call('list_pages')).pages;
  let about;

  await check('a published page opens at its url with its Markdown rendered', async () => {
    about = await call('create_page', {
      title: 'About & Us',
      body_markdown: '## Our story\n\nMade by **hand**.\n\n"><script>alert("pages-test")</script>',
      published: true,
    });
    assert.match(about.id, /^page_/);
    assert.deepEqual([about.slug, about.published, about.in_menus], ['about-us', true, []]);
    assert.match(about.note, /add_menu_item/);
    const { status, html } = await page(about.url);
    assert.equal(status, 200);
    assert.match(html, /<h1[^>]*>\s*About &amp; Us\s*<\/h1>/);
    assert.match(html, /<h2[^>]*>\s*Our story\s*<\/h2>/);
    assert.match(html, /<strong>hand<\/strong>/);
  });

  await check('a script in the text is shown as text, never run', async () => {
    const { html } = await page(about.url);
    // The text is also in the description meta tag. A tag inside a quoted attribute does
    // nothing, so drop those: if the "> above had closed the attribute, it would be left.
    const tags = html.replace(/="[^"]*"/g, '=""');
    assert.match(tags, /&lt;script&gt;alert\(&quot;pages-test/);
    assert.doesNotMatch(tags, /<script[^>]*>\s*alert\(/);
  });

  await check('shoppers cannot open a draft until it is published', async () => {
    const draft = await call('create_page', { title: 'Returns' });
    assert.equal(draft.published, false);
    assert.match(draft.note, /Once it is published/);
    assert.equal((await page(draft.url)).status, 404);
    await call('update_page', { id: draft.id, published: true });
    assert.equal((await page(draft.url)).status, 200);
    await call('update_page', { id: draft.id, published: false });
    assert.equal((await page(draft.url)).status, 404);
    await call('delete_page', { id: draft.id });
  });

  await check('a refused page leaves no draft behind', async () => {
    const before = await sql('SELECT id FROM pages ORDER BY id');
    assert.match(await refuse('create_page', { title: '   ' }), /Title is required/);
    assert.match(await refuse('create_page', { title: 'x'.repeat(121) }), /120 characters or fewer/);
    assert.match(await refuse('create_page', { title: 'Odd', layout: 'sideways' }), /layout/);
    assert.match(await refuse('create_page', { title: 'Long', body_markdown: 'x'.repeat(100_001) }), /100,000 characters/);
    assert.deepEqual(await sql('SELECT id FROM pages ORDER BY id'), before);
  });

  await check('a page whose image is not in the library stays a draft, with a warning', async () => {
    const saved = await call('create_page', {
      title: 'Lookbook',
      body_markdown: '![A hat](/images/uploads/not-there.jpg)',
      published: true,
    });
    assert.equal(saved.published, false);
    assert.match(saved.warning, /not published because 1 image is missing/);
    assert.deepEqual(saved.missing_images, ['/images/uploads/not-there.jpg']);
    assert.equal((await page(saved.url)).status, 404);
    await call('delete_page', { id: saved.id });
  });

  await check('a rename keeps the address and the text', async () => {
    const renamed = await call('update_page', { id: 'about-us', title: 'Who we are' });
    assert.deepEqual([renamed.id, renamed.slug, renamed.published], [about.id, 'about-us', true]);
    const { status, html } = await page(about.url);
    assert.equal(status, 200);
    assert.match(html, /<h1[^>]*>\s*Who we are\s*<\/h1>/);
    assert.match(html, /Our story/);
  });

  await check('the list leaves the text out, and get_page has it', async () => {
    const row = (await listed()).find((p) => p.id === about.id);
    assert.equal(row.title, 'Who we are');
    assert.equal('body_markdown' in row, false);
    assert.match((await call('get_page', { id: about.id })).body_markdown, /^## Our story/);
  });

  await check('deleting the home page says so, and the product list shows there again', async () => {
    const [before] = await sql("SELECT value FROM settings WHERE key = 'home_page'");
    const restore = before
      ? `UPDATE settings SET value = '${before.value}' WHERE key = 'home_page'`
      : "DELETE FROM settings WHERE key = 'home_page'";
    await sql("INSERT INTO products (name, slug, price_cents, stock, public_id) VALUES ('Homepage Mug', 'homepage-mug', 900, 3, 'prod_pages00001')");
    try {
      const [{ id }] = await sql(`SELECT id FROM pages WHERE public_id = '${about.id}'`);
      await sql(`INSERT OR REPLACE INTO settings (key, value) VALUES ('home_page', 'page:${id}')`);
      const home = (await page('/')).html;
      assert.match(home, /Our story/);
      assert.doesNotMatch(home, /Homepage Mug/);

      const gone = await call('delete_page', { id: about.id });
      assert.deepEqual([gone.deleted, gone.was_home_page], [about.id, true]);
      const { status, html } = await page('/');
      assert.equal(status, 200);
      assert.match(html, /Homepage Mug/);
      assert.doesNotMatch(html, /Our story/);
      assert.equal((await page(about.url)).status, 404);
      assert.equal((await listed()).some((p) => p.id === about.id), false);
    } finally {
      await sql(restore);
      await sql("DELETE FROM products WHERE slug = 'homepage-mug'");
    }
  });
}
