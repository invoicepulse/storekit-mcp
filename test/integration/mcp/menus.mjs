import assert from 'node:assert/strict';

export default async function menus({ call, refuse, page, sql, check }) {
  /** The links in the storefront's header or footer, in order, as [address, text]. */
  const links = async (menu) => {
    const { html } = await page('/');
    const [, part] = html.match(new RegExp(`<${menu}[\\s>]([\\s\\S]*?)</${menu}>`));
    return [...part.matchAll(/<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, text]) => [
      href,
      text.replace(/<[^>]*>/g, '').trim(),
    ]);
  };
  const shows = async (menu, href, text) =>
    (await links(menu)).some((link) => link[0] === href && link[1] === text);
  const added = [];
  const add = async (args) => {
    const item = await call('add_menu_item', args);
    added.push(item.id);
    return item;
  };

  const shipping = await call('create_page', { title: 'Shipping info', body_markdown: 'Two days.', published: true });
  const story = await call('create_page', { title: 'Our story', published: true });
  let shippingItem;
  let storyItem;

  await check('a new link shows in the menu it was added to', async () => {
    shippingItem = await add({ menu: 'footer', type: 'page', target_id: shipping.id });
    assert.match(shippingItem.id, /^nav_/);
    assert.deepEqual(
      [shippingItem.menu, shippingItem.target_id, shippingItem.label, shippingItem.visible, shippingItem.url],
      ['footer', shipping.id, null, true, shipping.url],
    );
    assert.ok(await shows('footer', '/pages/shipping-info', 'Shipping info'));
    assert.equal(await shows('header', '/pages/shipping-info', 'Shipping info'), false);

    storyItem = await add({ menu: 'header', type: 'page', target_id: 'our-story', label: 'About' });
    assert.ok(await shows('header', '/pages/our-story', 'About'));
    assert.deepEqual((await call('get_page', { id: story.id })).in_menus, ['header']);
  });

  await check('a new label shows, and null goes back to the name of the page', async () => {
    await call('update_menu_item', { id: shippingItem.id, label: 'Delivery' });
    assert.ok(await shows('footer', '/pages/shipping-info', 'Delivery'));
    const reset = await call('update_menu_item', { id: shippingItem.id, label: null });
    assert.deepEqual([reset.label, reset.text], [null, 'Shipping info']);
    assert.ok(await shows('footer', '/pages/shipping-info', 'Shipping info'));
  });

  await check('a link moves to the position given', async () => {
    const second = await add({ menu: 'footer', type: 'page', target_id: story.id });
    const order = async () =>
      (await links('footer')).map(([href]) => href).filter((href) => /shipping-info|our-story/.test(href));
    assert.deepEqual(await order(), ['/pages/shipping-info', '/pages/our-story']);
    assert.equal((await call('update_menu_item', { id: second.id, position: 1 })).position, 1);
    assert.deepEqual(await order(), ['/pages/our-story', '/pages/shipping-info']);
    const last = await call('update_menu_item', { id: second.id, position: 99 });
    assert.equal(last.position, (await call('get_menus')).footer.items.length);
    assert.deepEqual(await order(), ['/pages/shipping-info', '/pages/our-story']);
  });

  await check('Home can be in a menu once, and takes no target', async () => {
    assert.match(await refuse('add_menu_item', { menu: 'footer', type: 'home', target_id: shipping.id }), /no target_id/);
    if (!(await call('get_menus')).footer.items.some((item) => item.type === 'home')) {
      await add({ menu: 'footer', type: 'home' });
    }
    assert.ok(await shows('footer', '/', 'Home'));
    assert.match(await refuse('add_menu_item', { menu: 'footer', type: 'home' }), /already in the footer menu/);
  });

  await check('a draft page or a hidden product is refused, saying how to fix it', async () => {
    const draft = await call('create_page', { title: 'Not ready' });
    await sql("INSERT INTO products (name, slug, price_cents, stock, active, public_id) VALUES ('Hidden', 'menu-hidden', 900, 3, 0, 'prod_menus00001')");
    const before = await call('get_menus');
    assert.match(await refuse('add_menu_item', { menu: 'footer', type: 'page', target_id: draft.id }), /published to true with update_page/);
    assert.match(await refuse('add_menu_item', { menu: 'footer', type: 'product', target_id: 'menu-hidden' }), /active to true with update_product/);
    assert.match(await refuse('add_menu_item', { menu: 'footer', type: 'page' }), /Pass target_id/);
    assert.deepEqual(await call('get_menus'), before);
    await call('delete_page', { id: draft.id });
    await sql("DELETE FROM products WHERE slug = 'menu-hidden'");
  });

  await check('removing a link takes it out of the menu and leaves the page', async () => {
    const gone = await call('remove_menu_item', { id: shippingItem.id });
    assert.deepEqual([gone.removed, gone.menu, gone.text], [shippingItem.id, 'footer', 'Shipping info']);
    assert.equal(await shows('footer', '/pages/shipping-info', 'Shipping info'), false);
    assert.equal((await page('/pages/shipping-info')).status, 200);
    assert.match(await refuse('remove_menu_item', { id: shippingItem.id }), /No menu item/);
  });

  await check('a link to a deleted page stops showing, and the menu says why', async () => {
    const gone = await call('delete_page', { id: story.id });
    assert.deepEqual([...gone.hidden_from_menus].sort(), ['footer', 'header']);
    const item = (await call('get_menus')).header.items.find((i) => i.id === storyItem.id);
    assert.deepEqual([item.visible, item.url, item.target_id], [false, null, null]);
    assert.match(item.hidden_reason, /no longer exists/);
    assert.equal(await shows('header', '/pages/our-story', 'About'), false);
  });

  // Put the store back as it was for the scenarios that follow.
  const left = await call('get_menus');
  for (const { id } of [...left.header.items, ...left.footer.items]) {
    if (added.includes(id)) await call('remove_menu_item', { id });
  }
  await call('delete_page', { id: shipping.id });
}
