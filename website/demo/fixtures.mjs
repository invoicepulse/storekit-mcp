import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DESIGNS } from '../../src/features/design/designs.ts';
import { startTestStore, TEST_ORIGIN } from '../../test/helpers/integration-store.mjs';

export const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const publicId = (type, n) => type + '_' + String(n).padStart(10, '0');

export async function catalogs() {
  return Promise.all(
    DESIGNS.map(async (design) => {
      const slug = slugify(design.name);
      const {
        brand,
        tagline,
        products: items,
      } = JSON.parse(await readFile(new URL('./catalogs/' + slug + '.json', import.meta.url)));
      const root = '/demo/' + slug + '/';
      assert(brand && tagline && items.length === 12, slug);
      const products = items.map(
        ({ name, price, category, description, details, care, options }, i) => {
          assert(
            name &&
              description &&
              details &&
              care &&
              category &&
              Number.isSafeInteger(price) &&
              price > 0 &&
              options.length === 2,
            slug,
          );
          const key = slugify(name);
          return {
            name,
            price,
            category,
            description,
            details,
            care,
            key,
            id: publicId('prod', i + 1),
            href: root + 'shop/products/' + key + '/',
            image: root + 'photos/' + i + '.webp',
            variants: options.map((label, j) => ({
              label,
              id: publicId('var', 2 * i + j + 1),
              price: Math.round(price * (1 + j * 0.2)),
            })),
          };
        },
      );
      const categories = [...new Set(products.map((p) => p.category))].map((name) => ({
        name,
        key: slugify(name),
      }));
      assert.equal(new Set(categories.map((c) => c.key)).size, 4, slug);
      assert.equal(new Set(products.map((p) => p.key)).size, items.length, slug);
      return {
        ...design,
        currency: 'usd',
        slug,
        brand,
        tagline,
        cover: '/demo/covers/' + slug + '.webp',
        products,
        categories,
      };
    }),
  );
}

// These bindings are created in memory and discarded after rendering one shop.
// No merchant database or deployed Worker is read during the export.
export async function withStore(design, render) {
  const { mf, db, post } = await startTestStore({
    storeName: design.brand,
    currency: design.currency,
  });
  try {
    const saved = await post(
      '/admin/settings',
      { _action: 'save_design', design: design.id },
      { 'x-requested-with': 'fetch' },
    );
    assert.equal(saved.status, 204);
    const home = await post(
      '/admin/settings',
      { _action: 'save_home', home_page: 'showcase' },
      { 'x-requested-with': 'fetch' },
    );
    assert.equal(home.status, 204);
    const sql = (s, ...args) => db.prepare(s).bind(...args);
    const rows = [
      db.prepare(
        "INSERT INTO menu_items(location,target_type,position) VALUES ('header','catalog',0), ('footer','home',0), ('footer','catalog',1)",
      ),
    ];
    for (const [i, c] of design.categories.entries()) {
      rows.push(
        sql(
          'INSERT INTO categories(id,public_id,name,slug) VALUES (?,?,?,?)',
          i + 1,
          publicId('cat', i + 1),
          c.name,
          c.key,
        ),
        sql(
          "INSERT INTO menu_items(location,target_type,target_id,position) VALUES ('header','category',?,?)",
          i + 1,
          i + 1,
        ),
      );
    }
    for (const [i, p] of design.products.entries()) {
      const image = i + '.webp';
      rows.push(
        sql(
          `INSERT INTO products (id, public_id, name, slug, description, price_cents, stock, image_key, variant_label, created_at)
        VALUES (?,?,?,?,?,?,100,?,'Option',?)`,
          i + 1,
          p.id,
          p.name,
          p.key,
          [p.description, '## + Product details', p.details, '## + Care & use', p.care].join(
            '\n\n',
          ),
          p.price,
          image,
          '2025-01-' + String(25 - i).padStart(2, '0') + ' 12:00:00',
        ),
        sql(
          'INSERT INTO product_categories(product_id,category_id) VALUES (?,?)',
          i + 1,
          1 + design.categories.findIndex((c) => c.name === p.category),
        ),
        sql(
          'INSERT INTO product_images(product_id,public_id,image_key,alt) VALUES (?,?,?,?)',
          i + 1,
          publicId('pimg', i + 1),
          image,
          p.name,
        ),
      );
      for (const [j, v] of p.variants.entries())
        rows.push(
          sql(
            'INSERT INTO product_variants(product_id,public_id,label,price_cents,stock,active,position) VALUES (?,?,?,?,50,1,?)',
            i + 1,
            v.id,
            v.label,
            v.price,
            j,
          ),
        );
    }
    await db.batch(rows);
    await render(async (path) => {
      const res = await mf.dispatchFetch(TEST_ORIGIN + path, { redirect: 'manual' });
      assert.equal(res.status, 200, design.slug + ' ' + path + ' ' + res.status);
      return res.text();
    });
  } finally {
    await mf.dispose();
  }
}
