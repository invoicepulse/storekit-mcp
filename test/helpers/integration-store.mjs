import assert from 'node:assert/strict';
import { startBuiltWorker, TEST_ADMIN_SETUP_TOKEN } from './built-worker.mjs';

export const TEST_ORIGIN = 'https://shop.test';

/** An isolated built store with Admin signed in and every outbound request blocked. */
export async function startTestStore({ currency = 'usd', storeName = 'Task 7 Test Store' } = {}) {
  const { mf, db } = await startBuiltWorker({
    outbound: async (request) =>
      new Response(`Blocked outbound request: ${request.method} ${request.url}`, { status: 502 }),
  });
  let cookie = '';
  const send = (path, init = {}) =>
    mf.dispatchFetch(TEST_ORIGIN + path, {
      redirect: 'manual',
      ...init,
      headers: { origin: TEST_ORIGIN, ...(cookie && { cookie }), ...init.headers },
    });
  const post = (path, fields, headers) =>
    send(path, { method: 'POST', body: new URLSearchParams(fields), headers });
  const postJson = (path, body) =>
    send(path, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    });

  const setup = await post('/admin/setup', {
    store_name: storeName,
    time_zone: 'UTC',
    admin_password: 'throwaway-password',
    setup_token: TEST_ADMIN_SETUP_TOKEN,
    currency,
  });
  assert.equal(setup.status, 303, await setup.text());
  cookie = (setup.headers.get('set-cookie') ?? '').split(';')[0];
  assert.match(cookie, /^admin_session=./);

  return { mf, db, send, post, postJson };
}
