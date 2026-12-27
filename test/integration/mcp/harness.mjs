import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Boots the built storefront and the MCP Worker in one Wrangler process, linked by
// the same service binding production uses, on a fresh database that is deleted
// afterwards. A tiny router in front gives both one address. The port is a free one,
// so runs can overlap.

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

export async function startStore() {
  const dir = mkdtempSync(join(tmpdir(), 'minshop-mcp-'));
  const port = await freePort();
  const storeUrl = `http://127.0.0.1:${port}`;

  // The storefront's own names, whatever this checkout's wrangler.jsonc calls them.
  const storefront = JSON.parse(readFileSync(join(root, 'dist/server/wrangler.json'), 'utf8'));
  const database = storefront.d1_databases.find((d) => d.binding === 'DB');
  // Local D1 goes by database_id, or by the binding's name when there is none.
  const databaseId = database.database_id ?? 'DB';
  const mcpConfig = join(dir, 'mcp.jsonc');
  writeFileSync(
    mcpConfig,
    readFileSync(join(root, 'mcp/wrangler.template.jsonc'), 'utf8')
      .replace('"main": "src/index.ts"', `"main": ${JSON.stringify(join(root, 'mcp/src/index.ts'))}`)
      .replaceAll('__NAME__', storefront.name)
      .replaceAll('__DB_NAME__', database.database_name)
      .replaceAll('__DB_ID__', databaseId)
      // Every request here comes from one address, so leave room for a whole run.
      .replace('"limit": 30', '"limit": 150')
      .replace(/"vars": \{[^}]*\}/, `"vars": ${JSON.stringify({ STOREFRONT_URL: storeUrl, MCP_TOKEN: TOKEN })}`),
  );
  const routerConfig = join(dir, 'router.jsonc');
  writeFileSync(join(dir, 'router.mjs'), ROUTER);
  writeFileSync(
    routerConfig,
    JSON.stringify({
      name: 'mcp-test-router',
      main: 'router.mjs',
      compatibility_date: storefront.compatibility_date,
      services: [
        { binding: 'STORE', service: storefront.name },
        { binding: 'MCP', service: `${storefront.name}-mcp` },
      ],
    }),
  );

  const logFile = join(dir, 'wrangler.log');
  const out = openSync(logFile, 'a');
  const child = spawn(
    process.execPath,
    [
      join(root, 'node_modules/wrangler/bin/wrangler.js'), 'dev',
      '-c', routerConfig, '-c', join(root, 'dist/server/wrangler.json'), '-c', mcpConfig,
      '--port', String(port), '--ip', '127.0.0.1', '--inspector-port', '0',
      '--persist-to', join(dir, 'state'), '--show-interactive-dev-session=false',
    ],
    {
      cwd: root,
      env: { ...process.env, CI: '1', WRANGLER_REGISTRY_PATH: join(dir, 'registry'), WRANGLER_SEND_METRICS: 'false' },
      stdio: ['ignore', out, out],
      detached: true,
    },
  );
  const log = () => readFileSync(logFile, 'utf8');

  const stop = () => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      // Already gone.
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      stop();
      process.exit(1);
    });
  }

  /** Run SQL against the store's database, for fixtures and for checking what was saved. */
  const sql = async (statement) => {
    const response = await fetch(`${storeUrl}/cdn-cgi/explorer/api/d1/database/${databaseId}/raw`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: statement }),
    });
    const text = await response.text();
    assert.ok(response.ok, `SQL failed (${response.status}): ${text.slice(0, 500)}`);
    const { columns = [], rows = [] } = JSON.parse(text).result.at(-1)?.results ?? {};
    return rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]])));
  };

  try {
    // Wrangler answers nothing until every Worker in the group is up.
    const deadline = Date.now() + 60_000;
    while (!(await fetch(`${storeUrl}/robots.txt`).then((response) => response.status, () => 0))) {
      assert.ok(Date.now() < deadline && child.exitCode === null, 'The Workers did not start');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    // d1-integration.sh is what tests the migrations themselves. Here they only need to be in.
    const migrations = join(root, 'migrations');
    for (const file of readdirSync(migrations).sort()) {
      // The local D1 API refuses a comment with no statement after it, so drop those.
      const text = readFileSync(join(migrations, file), 'utf8').replace(/^\s*--.*$/gm, '');
      await sql(text.slice(0, text.lastIndexOf(';') + 1));
    }
    await sql("INSERT INTO settings (key, value) VALUES ('setup_complete', '1')");
  } catch (err) {
    console.error(`--- wrangler log\n${log().slice(-5000)}`);
    stop();
    throw err;
  }

  /** One raw JSON-RPC request. `token` and `session` are left off unless given. */
  const rpc = async (method, params = {}, { token, session, notify = false, verb = 'POST' } = {}) => {
    const response = await fetch(`${storeUrl}/mcp`, {
      method: verb,
      headers: {
        'content-type': 'application/json',
        accept: verb === 'GET' ? 'text/event-stream' : 'application/json, text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(session ? { 'mcp-session-id': session } : {}),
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
  const adminPage = async (path) => {
    if (!adminCookie) {
      // Set a password through the setup form, which also signs in.
      const response = await fetch(`${storeUrl}/admin/setup`, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded', origin: storeUrl },
        body: 'time_zone=UTC&admin_password=integration-password',
      });
      adminCookie = response.headers.get('set-cookie').split(';')[0];
      await sql("DELETE FROM settings WHERE key = 'time_zone'");
    }
    const response = await fetch(new URL(path, storeUrl), { headers: { cookie: adminCookie } });
    return response.text();
  };

  return {
    token: TOKEN,
    storeUrl,
    rpc,
    open,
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
    adminPage,
    /** A storefront page as a shopper gets it. */
    async page(path) {
      const response = await fetch(new URL(path, storeUrl), { redirect: 'manual' });
      return { status: response.status, html: await response.text(), headers: response.headers };
    },
  };
}
