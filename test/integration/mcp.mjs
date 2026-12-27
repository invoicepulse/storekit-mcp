import { readdirSync } from 'node:fs';
import { startStore } from './mcp/harness.mjs';

// Runs the store through its MCP server, the way an assistant would, and checks
// the result as a shopper sees it. Needs a build first: `npx astro build`.
//
//   node test/integration/mcp.mjs                every scenario
//   node test/integration/mcp.mjs categories     just that one

const only = process.argv.slice(2);
const names = readdirSync(new URL('./mcp/', import.meta.url))
  .filter((file) => file.endsWith('.mjs') && file !== 'harness.mjs')
  .map((file) => file.slice(0, -'.mjs'.length))
  .filter((name) => only.length === 0 || only.includes(name));

let failures = 0;
const store = await startStore();
try {
  for (const name of names) {
    console.log(`\n${name}`);
    const check = async (title, body) => {
      try {
        await body();
        console.log(`  ✓ ${title}`);
      } catch (err) {
        failures++;
        console.error(`  ✗ ${title}\n    ${err.stack ?? err.message}`);
      }
    };
    const scenario = (await import(`./mcp/${name}.mjs`)).default;
    const started = performance.now();
    await scenario({ ...store, check });
    console.log(`  ${((performance.now() - started) / 1000).toFixed(1)} s`);
  }
  if (failures > 0) console.error(`\n--- wrangler log\n${store.log().slice(-5000)}`);
} finally {
  store.stop();
}
if (failures > 0) {
  console.error(`\n${failures} MCP check(s) failed.`);
  process.exit(1);
}
console.log('\nMCP integration checks passed.');
process.exit(0);
