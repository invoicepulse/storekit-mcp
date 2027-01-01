/** Optional Playwright smoke test against the exported site served on loopback. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { formatMoney } = require('../../src/money.ts');
const designs = require('../dist/demo/designs.json');
const origin = 'http://127.0.0.1:8783';
const errors = [];

async function fits(page) {
  const size = await page.locator('html').evaluate((el) => [el.scrollWidth, el.clientWidth]);
  assert.ok(size[0] <= size[1] + 1, 'Horizontal overflow ' + size);
}

async function visit(p, { slug, id, name, currency }, mobile) {
  const base = '/demo/' + slug + '/';
  await p.setViewportSize(mobile ? { width: 360, height: 780 } : { width: 1440, height: 900 });
  await p.goto(origin + base);
  await fits(p);
  const shop = p.frameLocator('#shop-frame');
  const dialog = shop.locator('.demo-dialog');
  await shop.locator('#demo-data').waitFor({ state: 'attached' });
  await fits(shop);
  const product = JSON.parse(await shop.locator('#demo-data').textContent()).products[0];
  assert.equal(JSON.parse(await shop.locator('#demo-data').textContent()).products.length, 12);
  const variant = product.variants[1];
  for (const mode of mobile ? ['desktop', 'phone'] : ['phone', 'desktop']) {
    await p.locator('[data-viewport-btn=' + mode + ']').click();
    const width = await shop.locator('html').evaluate((el) => el.clientWidth);
    assert.ok(mode === 'desktop' ? width >= 1279 : width <= 412, mode + ' viewport ' + width);
    if (!mobile && mode === 'phone') {
      assert.deepEqual(
        await shop.locator('html').evaluate(() => [innerWidth, innerHeight]),
        [390, 844],
      );
    }
    await fits(shop);
  }
  assert.equal(await shop.locator('.fh-shelves label').count(), 5);
  await shop.locator('.fh-shelves label').nth(1).click();
  assert.equal(await shop.locator('.fh-panel:visible').count(), 1);
  await shop.locator('.fh-more:visible').waitFor();
  await shop.locator('.fh-all').first().click();
  await p.waitForURL(origin + base + '#/products/');
  await shop.locator('.fh-shelves').waitFor({ state: 'detached' });
  await fits(shop);
  const disclosure = shop.locator('[data-nav-disclosure] summary:visible').first();
  if (await disclosure.count()) {
    await disclosure.press('Enter');
    await shop
      .locator('[data-nav-disclosure] a[href*="/categories/"]:visible')
      .first()
      .press('Enter');
  } else {
    await shop.locator('a[href*="/categories/"]:visible').first().press('Enter');
  }
  await shop.locator('a[href*="/categories/"][href$="/by-price-asc/"]:visible').first().click();
  await p.waitForURL(/#\/categories\/.+\/by-price-asc\/$/);
  await fits(shop);
  const search = shop.locator('[name=q]:visible').first();
  if (await search.count()) {
    await search.fill(product.name);
    await search.press('Enter');
  } else {
    await shop.locator('[data-demo-search]:visible').first().click();
    await dialog.locator('input').fill(product.name);
  }
  await dialog.locator('a').first().click();
  await shop.locator('[data-options-form]').waitFor();
  await p.waitForURL(origin + base + '#/products/' + product.key + '/');
  await fits(shop);
  const sections = shop.locator('.markdown-content details');
  assert.equal(await sections.count(), 2);
  await sections.first().locator('summary').press('Enter');
  await sections.first().locator('p').first().waitFor();
  assert.equal(await p.locator('#open-shop').evaluate((el) => el.href), p.url());
  if (!mobile) {
    await p.goBack();
    await p.waitForURL(/#\/categories\/.+\/by-price-asc\/$/);
    await p.goForward();
    await p.waitForURL(origin + base + '#/products/' + product.key + '/');
    await p.reload();
    await shop.locator('[data-options-form]').waitFor();
  }
  await shop.locator('[name=variant_id]').nth(1).check();
  assert.equal(
    (await shop.locator('[data-price-display]').first().innerText()).trim(),
    formatMoney(variant.price, currency),
  );
  await shop.locator('[data-demo-express]').click();
  await dialog.getByText('Demo checkout').waitFor();
  await dialog.getByText('Cancel').click();
  await shop.locator('[data-options-form] button:not([data-demo-express])').first().click();
  await dialog.getByRole('button', { name: /Increase/ }).click();
  assert.ok((await dialog.innerText()).includes(variant.label + ' × 2'));
  await fits(shop);
  await p.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await p
    .locator('#template-switcher')
    .selectOption('/demo/' + (slug === 'classic' ? 'bloom' : 'classic') + '/');
  await p.waitForURL(origin + '/demo/' + (slug === 'classic' ? 'bloom' : 'classic') + '/');
  await shop.locator('.fh-shelves').waitFor();
  await shop.locator('[data-demo-cart]:visible').first().click();
  await dialog.getByText('Your cart is empty.').waitFor();
  await p.locator('#template-switcher').selectOption(base);
  await p.waitForURL(origin + base);
  await shop.locator('.fh-shelves').waitFor();
  await shop.locator('[data-demo-cart]:visible').first().click();
  await dialog.getByText('Proceed to checkout').click();
  await dialog.getByText('Place demo order').click();
  await dialog.getByText('Order confirmed').waitFor();
  await p.keyboard.press('Escape');
  await shop.locator('[data-demo-cart]:visible').first().click();
  await dialog.getByText('Your cart is empty.').waitFor();
  await p.locator('.pv-use').click();
  await p.waitForURL(origin + '/?template=' + slug + '#setup');
  assert.equal(await p.locator('#prompt-design-select').inputValue(), id);
  const preview = p.locator('#instructions');
  assert.ok(
    await preview.evaluate(
      (el) => el.clientHeight <= 3 * parseFloat(getComputedStyle(el).lineHeight) + 1,
    ),
  );
  for (const mode of ['sample', 'empty']) {
    await p.locator('[name=catalog_mode][value=' + mode + ']').check();
    await p.locator('#copy-prompt').click();
    await p
      .locator('#copy-status')
      .filter({ hasText: /Copied!/ })
      .waitFor();
    const prompt = await p.evaluate(() => navigator.clipboard.readText());
    assert.ok(prompt.includes('/admin/setup?design=' + id + '&catalog=' + mode + '&home=showcase'));
    assert.ok(prompt.includes('ADMIN_SETUP_TOKEN'));
    assert.ok(prompt.endsWith('Leave real payments off.'));
  }
  await fits(p);
  console.log(name, mobile ? 'mobile' : 'desktop', 'OK');
}
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
    p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.route('**/*', (route) => {
      const req = route.request();
      if (req.url().startsWith(origin + '/') && req.method() === 'GET') return route.continue();
      errors.push(req.url());
      return route.abort();
    });
    await p.goto(origin + '/demo/');
    await p.keyboard.press('/');
    await p.keyboard.type('Dotparade');
    assert.equal(await p.locator('[data-card]:visible').count(), 1);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('[data-card]:visible').count(), designs.length);
    for (const mobile of [false, true]) {
      for (const design of designs) {
        try {
          await visit(p, design, mobile);
        } catch (e) {
          console.error(design.slug, p.url(), e);
          throw e;
        }
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
