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

// The setup wizard is open until an admin password exists, and finishing it signs
// us in. That is the only way to an admin session in a clean-room store.
const setup = await request('/admin/setup', {
  method: 'POST',
  headers: { origin },
  body: new URLSearchParams({
    store_name: 'Design Test',
    time_zone: 'UTC',
    admin_password: 'integration-only-password',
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

/** The design a page is wearing, read from the one stylesheet it links. */
async function shown(path) {
  const html = await (await request(path)).text();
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
for (const id of ids) {
  const status = await save(id);
  check(status === 204, `saving "${id}" returned HTTP ${status}`);
  for (const [i, design] of (await Promise.all(PATHS.map(shown))).entries()) {
    check(design === id, `${PATHS[i]} shows "${design}" right after switching to "${id}"`);
  }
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
