import assert from 'node:assert/strict';
import { startBuiltWorker, TEST_ADMIN_SETUP_TOKEN } from '../helpers/built-worker.mjs';

const ORIGIN = 'https://bootstrap.test';
const FIELDS = {
  store_name: 'Bootstrap Test',
  time_zone: 'UTC',
  currency: 'usd',
  admin_password: 'throwaway-password',
};

async function post(worker, fields, cookie = '') {
  return worker.mf.dispatchFetch(`${ORIGIN}/admin/setup`, {
    method: 'POST',
    redirect: 'manual',
    headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: new URLSearchParams(fields),
  });
}

async function settingsCount(worker) {
  return worker.db.prepare('SELECT COUNT(*) AS n FROM settings').first('n');
}

// A fresh production Worker without its deployment secret cannot be claimed through
// the public setup form, even when the caller supplies every other valid field.
{
  const worker = await startBuiltWorker({ adminSetupToken: null });
  try {
    const response = await post(worker, { ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN, seed_demo: 'on' });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /no Admin setup credential[\s\S]*ADMIN_SETUP_TOKEN/);
    assert.equal(await settingsCount(worker), 0, 'missing server credential allowed a settings write');
    assert.equal(await worker.db.prepare('SELECT COUNT(*) AS n FROM products').first('n'), 0);
  } finally {
    await worker.mf.dispose();
  }
  console.log('admin bootstrap: missing server credential fails closed before writes');
}

{
  const worker = await startBuiltWorker();
  try {
    const form = await worker.mf.dispatchFetch(`${ORIGIN}/admin/setup`, { redirect: 'manual' });
    assert.equal(form.status, 200);
    assert.match(await form.text(), /name="setup_token"/);

    for (const setup_token of ['', 'wrong-token']) {
      const response = await post(worker, { ...FIELDS, setup_token, seed_demo: 'on' });
      assert.equal(response.status, 200);
      assert.match(await response.text(), /Enter the Admin setup credential/);
      assert.equal(await settingsCount(worker), 0, 'bad credential allowed a settings write');
      assert.equal(await worker.db.prepare('SELECT COUNT(*) AS n FROM products').first('n'), 0);
    }
    console.log('admin bootstrap: missing and wrong credentials change nothing');

    const setup = await post(worker, { ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN });
    assert.equal(setup.status, 303, await setup.text());
    const cookie = setup.headers.getSetCookie().find((line) => line.startsWith('admin_session='))?.split(';')[0];
    assert.ok(cookie, 'valid setup returned no admin session');
    assert.equal(await worker.db.prepare("SELECT COUNT(*) AS n FROM settings WHERE key = 'admin_password_hash'").first('n'), 1);
    assert.equal(await worker.db.prepare("SELECT value FROM settings WHERE key = 'setup_complete'").first('value'), '1');

    // The bootstrap credential is not a second password. Once an Admin password and
    // signed session exist, the same form follows the existing authenticated path.
    const again = await post(worker, {
      store_name: 'Existing Admin', time_zone: 'UTC', currency: 'usd', admin_password: '',
    }, cookie);
    assert.equal(again.status, 303, await again.text());
    assert.equal(await worker.db.prepare("SELECT value FROM settings WHERE key = 'store_name'").first('value'), 'Existing Admin');
    console.log('admin bootstrap: valid credential succeeds; existing Admin needs no bootstrap token');
  } finally {
    await worker.mf.dispose();
  }
}

// ── First-run design selection ───────────────────────────────────────────────
// The design picked in the setup wizard is preselected from ?design=..., saved
// with setup, and worn by the storefront on the same un-rebuilt Worker.
const { resolveTheme, discoverThemeIds } = await import('../../scripts/themes.mjs');
const DEFAULT_ID = resolveTheme().id;
const VALID_DESIGNS = [...discoverThemeIds()];
const UNKNOWN_DESIGN = 'no-such-design-zzz';
const DESIGN_TO_TEST = DEFAULT_ID === 'studio' ? 'market' : 'studio';

const blockOutbound = async (request) =>
  new Response(`Blocked outbound request: ${request.method} ${request.url}`, { status: 502 });
const startIsolatedWorker = (options = {}) =>
  startBuiltWorker({ outbound: blockOutbound, ...options });

async function get(worker, path, cookie = '') {
  return worker.mf.dispatchFetch(`${ORIGIN}${path}`, {
    redirect: 'manual',
    headers: cookie ? { cookie } : {},
  });
}

function savedDesign(worker) {
  return worker.db.prepare("SELECT value FROM settings WHERE key = 'design'").first('value');
}

function selectedDesign(html) {
  const select = html.match(/<select\b[^>]*\bname="design"[^>]*>[\s\S]*?<\/select>/)?.[0];
  if (select) {
    const selected = [...select.matchAll(/<option\b[^>]*>/g)]
      .map(([tag]) => tag)
      .find((tag) => /\sselected(\s|=|>|\/|$)/.test(tag));
    return selected ? selected.match(/\bvalue="([^"]*)"/)?.[1] ?? null : null;
  }
  return null;
}

/** Stylesheet href of the design the homepage wears (Layout.astro links one). */
async function homepageStylesheet(worker) {
  const response = await get(worker, '/');
  assert.equal(response.status, 200, `homepage returned HTTP ${response.status}`);
  const html = await response.text();
  assert.ok(!html.includes(UNKNOWN_DESIGN), 'homepage markup contains the unknown design id');
  const hrefs = [...html.matchAll(/<link\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => /\brel="stylesheet"/.test(tag))
    .map((tag) => tag.match(/\bhref="([^"]+)"/)?.[1])
    .filter(Boolean);
  const storefront = hrefs.filter((href) =>
    VALID_DESIGNS.some((id) => href.includes(`/${id}.`) || href.endsWith(`/${id}.css`)),
  );
  assert.equal(storefront.length, 1, `expected one storefront stylesheet, got ${JSON.stringify(hrefs)}`);
  return storefront[0];
}

function assertWears(href, id) {
  assert.ok(
    href.includes(`/${id}.`) || href.endsWith(`/${id}.css`),
    `expected homepage stylesheet for "${id}", got "${href}"`,
  );
}

{
  const worker = await startIsolatedWorker();
  try {
    const plain = await get(worker, '/admin/setup');
    assert.equal(plain.status, 200);
    const plainHtml = await plain.text();
    assert.match(plainHtml, /\bname="design"/, 'setup form has no design picker');
    assert.equal(selectedDesign(plainHtml), DEFAULT_ID, 'setup without ?design= does not preselect the default');

    for (const id of [DESIGN_TO_TEST, 'lab']) {
      const response = await get(worker, `/admin/setup?design=${encodeURIComponent(id)}`);
      assert.equal(response.status, 200);
      assert.equal(selectedDesign(await response.text()), id, `GET /admin/setup?design=${id} did not preselect "${id}"`);
    }

    for (const mode of ['sample', 'empty', 'unknown']) {
      const page = await get(worker, '/admin/setup?design=tutti&catalog=' + mode);
      const markup = await page.text();
      assert.equal(selectedDesign(markup), 'tutti');
      const box = markup.match(/<input\b[^>]*name="seed_demo"[^>]*>/)?.[0];
      assert.ok(box);
      assert.equal(/\schecked\b/.test(box), mode === 'sample');
    }
    assert.equal(await worker.db.prepare('SELECT COUNT(*) AS n FROM products').first('n'), 0);
    const featured = await get(worker, '/admin/setup?home=showcase');
    assert.match(await featured.text(), /name="featured_home"[^>]*checked/);
    assert.doesNotMatch(plainHtml, /name="featured_home"[^>]*checked/);
    const unknown = await get(worker, `/admin/setup?design=${UNKNOWN_DESIGN}`);
    assert.equal(unknown.status, 200);
    assert.notEqual(selectedDesign(await unknown.text()), UNKNOWN_DESIGN, 'unknown ?design= was preselected');
    assert.equal(await settingsCount(worker), 0, 'GET preselection wrote settings');
    console.log('admin bootstrap: setup preselects a valid ?design= and never an unknown one');
  } finally {
    await worker.mf.dispose();
  }
}

{
  const worker = await startIsolatedWorker();
  try {
    // A wrong bootstrap credential with a design in the body still writes nothing.
    const badAuth = await post(worker, {
      ...FIELDS, setup_token: 'wrong-token', design: DESIGN_TO_TEST, featured_home: 'on',
    });
    assert.equal(badAuth.status, 200);
    assert.equal(await settingsCount(worker), 0, 'unauthorized setup wrote design or settings');

    const form = await get(worker, `/admin/setup?design=${DESIGN_TO_TEST}`);
    assert.equal(form.status, 200);
    assert.equal(selectedDesign(await form.text()), DESIGN_TO_TEST);

    const setup = await post(worker, {
      ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN, design: DESIGN_TO_TEST, featured_home: 'on',
    });
    assert.equal(setup.status, 303, await setup.text());
    const cookie = setup.headers.getSetCookie().find((line) => line.startsWith('admin_session='))?.split(';')[0];
    assert.ok(cookie, 'valid setup with design returned no admin session');
    assert.equal(await savedDesign(worker), DESIGN_TO_TEST, 'setup did not save the chosen design');

    assert.equal(await worker.db.prepare("SELECT value FROM settings WHERE key = 'home_page'").first('value'), 'showcase');
    // Same Worker, never rebuilt or restarted: shoppers get the chosen design on `/`.
    assertWears(await homepageStylesheet(worker), DESIGN_TO_TEST);

    // Once a password exists, the normal Admin gate still protects /admin/setup:
    // a visitor without a session cannot open it or change the saved design.
    const visitorGet = await get(worker, `/admin/setup?design=lab`);
    assert.equal(visitorGet.status, 303, 'unauthenticated GET /admin/setup was not redirected');
    assert.match(visitorGet.headers.get('location') ?? '', /\/admin\/login/);
    const visitorPost = await post(worker, {
      ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN, design: 'lab',
    });
    assert.equal(visitorPost.status, 303, 'unauthenticated POST /admin/setup was not redirected');
    assert.match(visitorPost.headers.get('location') ?? '', /\/admin\/login/);
    assert.equal(await savedDesign(worker), DESIGN_TO_TEST, 'unauthenticated POST changed the design');
    assertWears(await homepageStylesheet(worker), DESIGN_TO_TEST);
    console.log('admin bootstrap: chosen design persists on homepage without rebuild; auth still enforced');
  } finally {
    await worker.mf.dispose();
  }
}

{
  const worker = await startIsolatedWorker();
  try {
    const response = await post(worker, {
      ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN, design: UNKNOWN_DESIGN,
    });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Choose one of the listed designs/);
    assert.equal(await settingsCount(worker), 0, 'an unknown design half-saved settings');
    assert.notEqual(await savedDesign(worker), UNKNOWN_DESIGN, 'unknown design was saved to settings');

    // Refusing the design left setup unfinished; finishing without one keeps the default.
    const setup = await post(worker, { ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN });
    assert.equal(setup.status, 303, await setup.text());
    assert.notEqual(await savedDesign(worker), UNKNOWN_DESIGN);
    assertWears(await homepageStylesheet(worker), DEFAULT_ID);
    console.log('admin bootstrap: unknown setup design never sets or renders an unknown design');
  } finally {
    await worker.mf.dispose();
  }
}

{
  const worker = await startIsolatedWorker();
  try {
    const setup = await post(worker, { ...FIELDS, setup_token: TEST_ADMIN_SETUP_TOKEN });
    assert.equal(setup.status, 303, await setup.text());
    assert.equal(await savedDesign(worker), null);
    assertWears(await homepageStylesheet(worker), DEFAULT_ID);
    console.log('admin bootstrap: setup without a design keeps the default storefront');
  } finally {
    await worker.mf.dispose();
  }
}
