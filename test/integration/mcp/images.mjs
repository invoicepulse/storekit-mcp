import assert from 'node:assert/strict';

// 1x1 PNGs, one red and one blue.
const RED = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const BLUE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==';

export default async function images({ call, refuse, page, sql, storeUrl, check }) {
  const mug = await call('create_product', { name: 'Blue Mug', price_cents: 1200, stock: 5 });
  const bytesAt = async (url) => {
    const response = await fetch(new URL(url, storeUrl));
    return { status: response.status, type: response.headers.get('content-type'), body: Buffer.from(await response.arrayBuffer()).toString('base64') };
  };
  let red;
  let gallery;

  await check('an uploaded image is stored and served exactly as it was', async () => {
    red = await call('upload_media', { data_base64: `data:image/png;base64,${RED}`, filename: 'red.png' });
    assert.match(red.id, /^med_/);
    assert.match(red.path, /^\/images\/media\/[0-9a-f]+\.png$/);
    assert.deepEqual([red.name, red.mime_type, red.width, red.height], ['red.png', 'image/png', 1, 1]);
    assert.deepEqual(await bytesAt(red.url), { status: 200, type: 'image/png', body: RED });
  });

  await check('a maximum-size base64 image passes through the MCP transport unchanged', async () => {
    const png = Buffer.from(RED, 'base64');
    const maximum = Buffer.concat([png, Buffer.alloc(2.5 * 1024 * 1024 - png.length)]);
    const uploaded = await call('upload_media', { data_base64: maximum.toString('base64'), filename: 'maximum.png' });
    assert.deepEqual(await bytesAt(uploaded.url), {
      status: 200,
      type: 'image/png',
      body: maximum.toString('base64'),
    });
    await call('delete_media', { id: uploaded.id });
  });

  await check('photos show on the product page, the first one as the main one', async () => {
    await call('add_product_image', { product_id: mug.id, media_id: red.id, alt: 'The mug from the front' });
    const added = await call('add_product_image', { product_id: 'blue-mug', data_base64: BLUE, filename: 'side.png' });
    gallery = added.images;
    assert.deepEqual(gallery.map((i) => [i.position, i.alt]), [[1, 'The mug from the front'], [2, null]]);
    assert.equal(added.added, gallery[1].id);
    const { html } = await page(mug.url);
    assert.match(html, /alt="The mug from the front"/);
    for (const { url } of gallery) assert.ok(html.includes(new URL(url).pathname));
    assert.ok((await page('/')).html.includes(red.path), 'the main photo is in the product list');
  });

  await check('moving a photo first makes it the main one', async () => {
    const moved = await call('update_product_image', { product_id: mug.id, image_id: gallery[1].id, position: 1, alt: 'From the side' });
    assert.deepEqual(moved.images.map((i) => i.id), [gallery[1].id, gallery[0].id]);
    const home = (await page('/')).html;
    assert.ok(home.includes(new URL(gallery[1].url).pathname) && !home.includes(red.path));
    // Past the end means last.
    const last = await call('update_product_image', { product_id: mug.id, image_id: gallery[1].id, position: 99 });
    assert.deepEqual(last.images.map((i) => i.id), [gallery[0].id, gallery[1].id]);
  });

  await check('an image in use cannot be deleted, and the answer says where it is used', async () => {
    assert.match(await refuse('delete_media', { id: red.id }), /Still used by 1 product \(Blue Mug\)/);
    const { media, total } = await call('list_media', {});
    assert.ok(total >= 2);
    assert.deepEqual(media.find((m) => m.id === red.id).used_by, { products: [{ id: mug.id, name: 'Blue Mug' }], pages: [], logo: false });
  });

  await check('an image shown only in the text of a product counts as in use', async () => {
    const chart = await call('upload_media', { data_base64: BLUE, filename: 'size-chart.png' });
    await call('update_product', { id: mug.id, description: `Sizes: ![chart](${chart.path})` });
    assert.ok((await page(mug.url)).html.includes(chart.path));
    const { media } = await call('list_media');
    assert.deepEqual(media.find((m) => m.id === chart.id).used_by.products, [{ id: mug.id, name: 'Blue Mug' }]);
    assert.match(await refuse('delete_media', { id: chart.id }), /Still used by 1 product \(Blue Mug\)/);
    await call('update_product', { id: mug.id, description: null });
    await call('delete_media', { id: chart.id });
  });

  await check('taking a photo off a product keeps the file; deleting it then removes the file too', async () => {
    const { images } = await call('remove_product_image', { product_id: mug.id, image_id: gallery[0].id });
    assert.deepEqual(images.map((i) => i.id), [gallery[1].id]);
    assert.doesNotMatch((await page(mug.url)).html, /The mug from the front/);
    const key = red.path.slice('/images/'.length);
    assert.equal((await sql(`SELECT COUNT(*) AS n FROM media WHERE image_key = '${key}'`))[0].n, 1);
    assert.deepEqual(await call('delete_media', { id: red.id }), { deleted: red.id, name: 'red.png' });
    assert.equal((await sql(`SELECT COUNT(*) AS n FROM media WHERE image_key = '${key}'`))[0].n, 0);
  });

  await check('an address inside a private network is refused before anything is fetched', async () => {
    const { host } = new URL(storeUrl);
    for (const url of [
      `http://${host}/images/x.png`, `https://${host}/x.png`, 'https://127.0.0.1/x.png', 'https://2130706433/x.png',
      'https://[::1]/x.png', 'https://169.254.169.254/latest/meta-data', 'https://localhost/x.png',
      'https://router.local/x.png', 'https://metadata.google.internal/x.png', 'https://user:pw@example.com/x.png',
      'https://example.com:8443/x.png', 'file:///etc/passwd', 'not an address',
    ]) {
      assert.match(await refuse('upload_media', { url }), /^The image address/, url);
      assert.match(await refuse('add_product_image', { product_id: mug.id, url }), /^The image address/, url);
    }
  });

  await check('only real images are accepted, whatever they claim to be', async () => {
    const encode = (text) => Buffer.from(text).toString('base64');
    for (const fake of ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', '<html></html>', '']) {
      assert.match(await refuse('upload_media', { data_base64: encode(fake), filename: 'photo.png' }), /JPEG, PNG, WebP or GIF/);
    }
    assert.match(await refuse('upload_media', { data_base64: 'A'.repeat(3_600_000) }), /2\.5 MB or smaller/);
    assert.match(await refuse('upload_media', {}), /either url or data_base64/);
    assert.match(await refuse('add_product_image', { product_id: mug.id, media_id: 'med_0000000000', data_base64: BLUE }), /exactly one/);
    assert.match(await refuse('update_product_image', { product_id: mug.id, image_id: 'pimg_0000000000', alt: 'x' }), /no image with id/);
  });

  await call('delete_product', { id: mug.id });
  for (const { id } of (await call('list_media')).media) await call('delete_media', { id });
}
