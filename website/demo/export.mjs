import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { appendFile, cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, serialize } from 'parse5';
import { catalogs, withStore } from './fixtures.mjs';
import { featuredShops, gallery, paintGuard, preview, setupOptions } from './preview.mjs';

const out = 'website/dist/demo';
const sorts = ['newest', 'price', 'name'].flatMap((sort) =>
  ['asc', 'desc'].map((dir) => '?sort=' + sort + '&dir=' + dir),
);

async function save(dir, html) {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.html'), html);
}

// Resolve only the routes this exporter actually writes. Unknown links fail
// the build rather than escaping to a merchant API or the marketing site.
function shopPath(url) {
  const { pathname, search, searchParams } = new URL(url, 'https://shop.test');
  let path = pathname === '/' ? '' : pathname.slice(1) + '/';
  if (search) {
    assert(sorts.includes(search), url);
    path += 'by-' + searchParams.get('sort') + '-' + searchParams.get('dir') + '/';
  }
  return path;
}

const demoAsset = (path) => path.replace(/\.css$/, '.demo.css');

function staticShop(html, design, routes, styles) {
  const doc = parse(html);
  const { slug, brand, products, currency } = design;
  const root = '/demo/' + slug + '/shop/';
  function keep(node) {
    const tag = node.tagName;
    const get = (key) => node.attrs?.find((a) => a.name === key)?.value;
    const set = (name, value = '') => {
      node.attrs = node.attrs.filter((a) => a.name !== name);
      node.attrs.push({ name, value });
    };
    if (
      ['script', 'iframe', 'base', 'object', 'embed'].includes(tag) ||
      get('data-cart-drawer') !== undefined
    )
      return false;
    if (tag === 'meta' && !get('charset') && !['viewport', 'description'].includes(get('name')))
      return false;
    if (tag === 'link') {
      if (get('rel') !== 'stylesheet') return false;
      const file = get('href');
      assert(
        file.startsWith('/_astro/' + design.id + '.') && /^\/_astro\/[\w.-]+\.css$/.test(file),
        file,
      );
      // Keep the original hashed URL reserved for the unmodified theme.
      set('href', demoAsset(file));
      styles.add(file.slice(1));
    }
    if (tag === 'img') {
      const image = products.find((_, i) => get('src') === '/images/' + i + '.webp');
      assert(image, get('src'));
      set('src', image.image);
      node.attrs = node.attrs.filter((a) => !['srcset', 'data-image-fade'].includes(a.name));
    }
    if (tag === 'a') {
      const href = get('href');
      if (href === '/cart' || href === '/search') {
        set('data-demo-' + href.slice(1));
        set('href', '#' + href.slice(1));
      } else if (href && !href.startsWith('#')) {
        const path = shopPath(href);
        assert(
          href.startsWith('/') && !href.startsWith('//') && routes.has(path),
          slug + ' unexpected link ' + href,
        );
        set('href', root + path);
      }
    }
    if (tag === 'form') {
      const action = new Map([
        ['/api/cart', 'cart'],
        ['/express', 'express'],
        ['/search', 'search'],
      ]).get(get('action'));
      assert(action, get('action'));
      set('data-demo-form', action);
      node.attrs = node.attrs.filter((a) => !['action', 'method'].includes(a.name));
    }
    if (get('formaction') !== undefined) {
      assert.equal(get('formaction'), '/express');
      set('data-demo-express');
      node.attrs = node.attrs.filter((a) => !['formaction', 'formmethod'].includes(a.name));
    }
    if (node.childNodes) node.childNodes = node.childNodes.filter(keep);
    return true;
  }
  keep(doc);
  const data = JSON.stringify({ slug, brand, products, currency }).replaceAll('<', '\\u003c');
  const policy =
    "default-src 'none'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'none'; base-uri 'none'";
  const additions =
    '<meta name="robots" content="noindex"><link rel="stylesheet" href="/demo/shop.css">';
  return serialize(doc)
    .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">')
    .replace('<meta charset="utf-8">', () => '<meta charset="utf-8">' + paintGuard)
    .replace('</head>', additions + '</head>')
    .replace(
      '</body>',
      () =>
        '<script type="application/json" id="demo-data">' +
        data +
        '</script><script type="module" src="/demo/shop.js"></script></body>',
    );
}

export async function exportDemos() {
  const shops = await catalogs();
  const designs = shops.map(({ products, categories, ...details }) => details);
  const styles = new Set();
  const homepage = await readFile('website/index.html', 'utf8');
  await save(
    'website/dist',
    homepage
      .replace('<!-- featured-shops -->', () => featuredShops(designs))
      .replace('<!-- template-options -->', () => setupOptions(designs)),
  );
  await save(out, gallery(designs));
  // The same dependency-free formatter runs in the storefront and in the demo cart.
  const money = await readFile('src/money.ts', 'utf8');
  await writeFile(join(out, 'money.js'), stripTypeScriptTypes(money));
  await writeFile(join(out, 'designs.json'), JSON.stringify(designs));
  for (const asset of ['preview.css', 'preview.js', 'shop.css', 'shop.js'])
    await cp('website/demo/' + asset, join(out, asset));
  for (const design of shops) {
    const dir = join(out, design.slug);
    const fonts = join('src/themes', design.id, 'fonts');
    const files = await readdir(fonts).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const file of files.filter((name) => name.endsWith('.txt'))) {
      await cp(join(fonts, file), join('website/dist/assets', design.id + '-' + file));
    }
    const cover = design.slug + '.webp';
    await cp(join('website/demo/covers', cover), join(out, 'covers', cover));

    for (const [i] of design.products.entries()) {
      const photo = design.slug + '/' + i + '.webp';
      await cp('website/demo/photos/' + photo, join(dir, 'photos', i + '.webp'));
    }
    const pages = ['/products', ...design.categories.map((c) => '/categories/' + c.key)].flatMap(
      (path) => [path, ...sorts.map((s) => path + s)],
    );
    pages.unshift('/');
    pages.push(...design.products.map((p) => '/products/' + p.key));
    const routes = new Set(pages.map(shopPath));
    await save(dir, preview(designs, design, routes));
    await withStore(design, async (get) => {
      for (const path of pages) {
        const html = staticShop(await get(path), design, routes, styles);
        await save(join(dir, 'shop', shopPath(path)), html);
      }
    });
    console.log(design.name, routes.size, 'static shop pages');
  }
  for (const file of await readdir('dist/client/_astro'))
    if (file.endsWith('.woff2')) styles.add('_astro/' + file);
  // Only mark the exported copies. Live store styles remain untouched.
  const ready = '\n:root{--demo-visible:visible;--demo-notice:none}\n';
  await appendFile(join(out, 'preview.css'), ready);
  for (const path of styles) {
    const destination = join('website/dist', demoAsset(path));
    await cp(join('dist/client', path), destination);
    if (path.endsWith('.css')) await appendFile(destination, ready);
  }
}
