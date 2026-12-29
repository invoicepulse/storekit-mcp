import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { unstable_getMiniflareWorkerOptions, unstable_splitSqlQuery } from 'wrangler';

const root = fileURLToPath(new URL('../../', import.meta.url));
const server = `${root}dist/server`;
export const TEST_ADMIN_SETUP_TOKEN = 'integration-admin-setup-token';
const migrations = readdirSync(`${root}migrations`)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .flatMap((file) => unstable_splitSqlQuery(readFileSync(`${root}migrations/${file}`, 'utf8')));

/** Bring an empty database up to date. */
export const migrate = (db) => db.batch(migrations.map((sql) => db.prepare(sql)));

/** The Worker `astro build` made, with its own bindings, as options for Miniflare. */
export function builtStorefront({ adminSetupToken = TEST_ADMIN_SETUP_TOKEN } = {}) {
  if (!existsSync(server)) throw new Error('dist/server is missing. Run `npm run build` first.');
  // The built config lists the bindings. Its module globs are the one part Miniflare 5
  // no longer takes, so the files are listed here instead, entry first.
  const { workerOptions, main } = unstable_getMiniflareWorkerOptions(`${server}/wrangler.json`);
  const { modulesRules: _globs, ...options } = workerOptions;
  const modules = readdirSync(server, { recursive: true })
    .map((file) => `${server}/${file}`)
    .filter((file) => file.endsWith('.mjs') && file !== main);
  return {
    ...options,
    name: 'store',
    modules: [main, ...modules].map((path) => ({ type: 'ESModule', path })),
    modulesRoot: server,
    bindings: {
      SECRETS_KEK: randomBytes(32).toString('base64'),
      AUTH_SECRET: randomBytes(32).toString('hex'),
      ...(adminSetupToken === null ? {} : { ADMIN_SETUP_TOKEN: adminSetupToken }),
    },
  };
}

/**
 * The built Worker with an empty, fully migrated database. Storage is temporary and gone
 * after dispose().
 *
 * `outbound` answers every request the Worker sends out, so nothing reaches the network.
 */
export async function startBuiltWorker({ outbound, adminSetupToken } = {}) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      ...builtStorefront({ adminSetupToken }),
      outboundService: outbound,
      // Local workerd has no cache.purge, so every Admin save logs this. It is harmless.
      handleStructuredLogs: ({ level, message }) => {
        if (!message.includes('workers_cache_purge_failed')) console.error(`    [${level}] ${message}`);
      },
    }),
  );
  const db = await mf.getD1Database('DB');
  await migrate(db);
  return { mf, db };
}
