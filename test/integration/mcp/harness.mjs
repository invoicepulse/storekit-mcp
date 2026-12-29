import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { convertV4MiniflareOptions, Miniflare, Response as WorkerResponse } from 'miniflare';
import {
  unstable_getMiniflareWorkerOptions as workerOptions,
  unstable_splitSqlQuery as splitSql,
} from 'wrangler';
import { builtStorefront, migrate, TEST_ADMIN_SETUP_TOKEN } from '../../helpers/built-worker.mjs';

// Runs the built storefront and the MCP Worker together, linked by the same service
// binding production uses, on an empty database that lives only in memory. A tiny
// router in front gives both one address.
//
// Miniflare directly, and not `wrangler dev`: that puts a proxy in front which stops
// altogether ("Network connection lost") when a Worker answers before it has read the
// whole request, as the MCP server does for a wrong token.

const root = fileURLToPath(new URL('../../..', import.meta.url));
const TOKEN = 'integration-test-token';

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const ROUTER = `export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    return (pathname.startsWith('/mcp') ? env.MCP : env.STORE).fetch(request);
  },
};`;

/** The MCP Worker as `wrangler deploy` would upload it, from the template merchants use. */
async function builtMcp(dir, databaseId, storeUrl) {
  const config = join(dir, 'mcp.jsonc');
  writeFileSync(
    config,
    readFileSync(join(root, 'mcp/wrangler.template.jsonc'), 'utf8')
      .replace('"main": "src/index.ts"', `"main": ${JSON.stringify(join(root, 'mcp/src/index.ts'))}`)
      .replaceAll('__NAME__', 'store')
      .replaceAll('__DB_NAME__', 'store-db')
      .replaceAll('__DB_ID__', databaseId)
      .replaceAll('__STORE_URL__', storeUrl)
      // Every request here comes from one address, so leave room for a whole run.
      .replace('"limit": 30', '"limit": 150'),
  );
  const outdir = join(dir, 'mcp');
  await promisify(execFile)(
    process.execPath,
    [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run', '-c', config, '--outdir', outdir],
    { cwd: root, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } },
  );
  const { modulesRules: _globs, ...options } = workerOptions(config).workerOptions;
  return {
    ...options,
    modules: [{ type: 'ESModule', path: join(outdir, 'index.js') }],
    modulesRoot: outdir,
    bindings: { ...options.bindings, MCP_TOKEN: TOKEN },
  };
}

export async function startStore() {
  const dir = mkdtempSync(join(tmpdir(), 'minshop-mcp-'));
  const port = await freePort();
  const storeUrl = `http://127.0.0.1:${port}`;
  const storefront = builtStorefront();
  const mcp = await builtMcp(dir, storefront.d1Databases.DB.id, storeUrl);

  // Nothing the storefront sends out reaches the network. A scenario that expects a request,
  // such as an email, answers it with onRequest().
  const refuseRequest = () => new WorkerResponse('No network in this test.', { status: 503 });
  let answer = refuseRequest;

  let output = '';
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      host: '127.0.0.1',
      port,
      handleStructuredLogs: ({ level, message }) => (output += `[${level}] ${message}\n`),
      workers: [
        {
          name: 'router',
          modules: true,
          script: ROUTER,
          compatibilityDate: storefront.compatibilityDate,
          serviceBindings: { STORE: 'store', MCP: 'store-mcp' },
        },
        { ...storefront, outboundService: (request) => answer(request) },
        { ...mcp, name: 'store-mcp' },
      ],
    }),
  );

  const stop = async () => {
    await mf.dispose().catch(() => {});
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop().then(() => process.exit(1)));

  let db;
  /** Run SQL against the store's database, for fixtures and for checking what was saved. */
  const sql = async (text) => {
    let rows = [];
    for (const statement of splitSql(text)) rows = (await db.prepare(statement).all()).results;
    return rows;
  };
  try {
    await mf.ready;
    db = await mf.getD1Database('DB', 'store');
    await migrate(db);
    await sql("INSERT INTO settings (key, value) VALUES ('setup_complete', '1')");
  } catch (err) {
    console.error(`--- server log\n${output.slice(-5000)}`);
    await stop();
    throw err;
  }
  const log = () => output;

  /** One raw JSON-RPC request. Everything in the last argument is left off unless given. */
  const rpc = async (method, params = {}, { token, session, address, notify = false, verb = 'POST' } = {}) => {
    const response = await fetch(`${storeUrl}/mcp`, {
      method: verb,
      headers: {
        'content-type': 'application/json',
        accept: verb === 'GET' ? 'text/event-stream' : 'application/json, text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(session ? { 'mcp-session-id': session } : {}),
        // Cloudflare sets this to the caller's real address, and nobody can fake it there.
        ...(address ? { 'cf-connecting-ip': address } : {}),
      },
      body: verb === 'POST' ? JSON.stringify({ jsonrpc: '2.0', ...(notify ? {} : { id: 1 }), method, params }) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    if (verb === 'GET' && response.ok) {
      await response.body.cancel();
      return { status: response.status };
    }
    const text = await response.text();
    const events = text.split('\n').filter((line) => line.startsWith('data: ')).map((line) => JSON.parse(line.slice(6)));
    const message = events.find((event) => event.id === 1);
    return {
      status: response.status,
      session: response.headers.get('mcp-session-id'),
      result: message?.result,
      error: message?.error,
      text,
    };
  };

  const open = async (token) => {
    const { session, status, text } = await rpc(
      'initialize',
      { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'integration', version: '1' } },
      { token },
    );
    assert.equal(status, 200, `The MCP session did not open: ${text}`);
    await rpc('notifications/initialized', {}, { token, session, notify: true });
    return session;
  };

  const session = await open(TOKEN);
  const invoke = async (name, args) => {
    const { result, error } = await rpc('tools/call', { name, arguments: args }, { token: TOKEN, session });
    assert.ok(result, `${name} gave no result: ${JSON.stringify(error)}`);
    return { failed: result.isError === true, text: result.content[0].text };
  };

  let adminCookie;
  /** A request from the signed-in merchant. */
  const admin = async (path, init = {}) => {
    if (!adminCookie) {
      // Set a password through the setup form, which also signs in.
      const response = await fetch(`${storeUrl}/admin/setup`, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded', origin: storeUrl },
        body: new URLSearchParams({
          time_zone: 'UTC',
          admin_password: 'integration-password',
          setup_token: TEST_ADMIN_SETUP_TOKEN,
        }),
      });
      adminCookie = response.headers.get('set-cookie').split(';')[0];
      await sql("DELETE FROM settings WHERE key = 'time_zone'");
    }
    return fetch(new URL(path, storeUrl), {
      redirect: 'manual',
      ...init,
      headers: { cookie: adminCookie, origin: storeUrl },
    });
  };

  return {
    token: TOKEN,
    storeUrl,
    rpc,
    open,
    db,
    sql,
    log,
    stop,
    /** Call an operator tool that should work. Returns its data. */
    async call(name, args = {}) {
      const { failed, text } = await invoke(name, args);
      assert.equal(failed, false, `${name} failed: ${text}`);
      return JSON.parse(text);
    },
    /** Call an operator tool that should be refused. Returns the reason it gives. */
    async refuse(name, args = {}) {
      const { failed, text } = await invoke(name, args);
      assert.equal(failed, true, `${name} should have been refused but returned: ${text}`);
      return text;
    },
    /** An Admin page as the signed-in merchant gets it. */
    adminPage: async (path) => (await admin(path)).text(),
    /** Submit an Admin form, as the signed-in merchant does. */
    async adminForm(path, fields) {
      const response = await admin(path, { method: 'POST', body: new URLSearchParams(fields) });
      assert.ok([302, 303].includes(response.status), `${path} answered ${response.status}`);
    },
    /** Answer the storefront's outgoing requests. Without a handler they fail again. */
    onRequest: (handler) => (answer = handler ?? refuseRequest),
    /** A storefront page as a shopper gets it. */
    async page(path) {
      const response = await fetch(new URL(path, storeUrl), { redirect: 'manual' });
      return { status: response.status, html: await response.text(), headers: response.headers };
    },
  };
}
