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
