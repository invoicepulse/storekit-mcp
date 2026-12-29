#!/usr/bin/env node
/**
 * Switching design the way a merchant does: save in Admin, then load the store, on
 * one built Worker that is never rebuilt or restarted.
 *
 * Run by d1-integration.sh against its Worker:
 *   node test/integration/designs.mjs <port> <wrangler state dir>
 */
import { execFileSync } from 'node:child_process';
import { discoverThemeIds, resolveTheme } from '../../scripts/themes.mjs';
import { TEST_ADMIN_SETUP_TOKEN } from '../helpers/built-worker.mjs';

const [port, stateDir] = process.argv.slice(2);
const origin = `http://127.0.0.1:${port}`;

const request = (path, init = {}) =>
  fetch(new URL(path, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
    ...init,
  });

function check(ok, message) {
  if (!ok) {
    console.error(`design switching failed: ${message}`);
    process.exit(1);
  }
}

// The credential-protected setup wizard signs us in after the first save. That is
// the only way to an admin session in a clean-room store.
const setup = await request('/admin/setup', {
  method: 'POST',
  headers: { origin },
  body: new URLSearchParams({
    store_name: 'Design Test',
    time_zone: 'UTC',
    admin_password: 'integration-only-password',
    setup_token: TEST_ADMIN_SETUP_TOKEN,
  }),
});
const session = setup.headers
  .getSetCookie()
  .find((cookie) => cookie.startsWith('admin_session='))
  ?.split(';')[0];
check(session, `setup gave no admin session (HTTP ${setup.status})`);

/** Save a design as the settings page's own script does. Returns the HTTP status. */
async function save(design, cookie = session) {
  const response = await request('/admin/settings', {
    method: 'POST',
    headers: { origin, cookie, 'x-requested-with': 'fetch' },
    body: new URLSearchParams({ _action: 'save_design', design }),
  });
  return response.status;
}

/** Page body per path and design, to prove the templates change and not only the CSS. */
const bodies = new Map();

/** The design a page is wearing, read from the one stylesheet it links. */
async function shown(path) {
  const html = await (await request(path)).text();
  bodies.set(path, [
    ...(bodies.get(path) ?? []),
    { header: html.match(/<header[\s\S]*?<\/header>/)?.[0], main: html.match(/<main[\s\S]*?<\/main>/)?.[0] },
  ]);
  const sheets = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)].map(
    ([tag]) => tag.match(/\bhref="([^"]+)"/)?.[1],
  );
  check(sheets.length === 1, `${path} links ${sheets.length} stylesheets, expected only the active one`);
  const css = await (await request(sheets[0])).text();
  return css.match(/--minshop-css-entry:\s*storefront-([a-z0-9-]+)/)?.[1];
}

// Every page type that renders a design's templates or wears its stylesheet.
const PATHS = [
  '/',
  '/products/sample-tee',
  '/categories/apparel',
  '/search?q=sample',
  '/pages/shipping',
  '/cart',
  '/no-such-page',
];
const fallback = resolveTheme().id;

check((await shown('/')) === fallback, 'a store with no saved design does not show the default one');

const ids = discoverThemeIds();
bodies.clear();
for (const id of ids) {
  const status = await save(id);
  check(status === 204, `saving "${id}" returned HTTP ${status}`);
  for (const [i, design] of (await Promise.all(PATHS.map(shown))).entries()) {
    check(design === id, `${PATHS[i]} shows "${design}" right after switching to "${id}"`);
  }
}

for (const [path, seen] of bodies) {
  const headers = new Set(seen.map((page) => page.header));
  check(headers.size === ids.length, `${path} has only ${headers.size} different headers in ${ids.length} designs`);
}
for (const path of ['/', '/products/sample-tee', '/categories/apparel', '/search?q=sample']) {
  const mains = new Set(bodies.get(path).map((page) => page.main));
  check(mains.size === ids.length, `${path} has only ${mains.size} different layouts in ${ids.length} designs`);
}

const last = ids.at(-1);
check((await save('no-such-design')) === 400, 'an unknown design was accepted');
check((await save(ids[0], '')) !== 204, 'a visitor without an admin session could switch the design');
check((await shown('/')) === last, 'a rejected save still changed the design');

// A design can disappear in an update. The store must keep selling, and Admin must say why.
execFileSync(
  'npx',
  ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', stateDir,
   '--command', "UPDATE settings SET value = 'removed-design' WHERE key = 'design';"],
  { stdio: 'ignore' },
);
check((await shown('/')) === fallback, 'a saved design that no longer exists does not fall back to the default');
const settings = await (await request('/admin/settings', { headers: { cookie: session } })).text();
check(settings.includes('is not in this version of the store'), 'Admin does not explain the fallback');

console.log(`design switching: ${ids.length} designs on ${PATHS.length} page types, no rebuild`);
