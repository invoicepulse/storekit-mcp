# Building the MCP server inside a Cloudflare Worker

Checked 27 December 2026 by one research agent. A planned second check of these claims did not run, so open the source before you rely on one. **Key** marks a fact that would change the design if it were wrong.

## Summary

Build it on the official TypeScript SDK v2 (`@modelcontextprotocol/server` 2.6.0). Its `createMcpHandler` runs in a Worker with no session, Durable Object or framework. The current MCP spec, 2026-07-28, removed sessions and the `initialize` handshake, so stateless is now the standard design. Claude Code uses that revision, but Codex still defaults to the older handshake, so the endpoint must serve both. The SDK does that by default.

Cloudflare recommends a wrapper around the same function from its `agents` package and has deprecated `McpAgent`. `@hono/mcp` is tied to SDK v1, which will not get the new spec.

CPU is the one real free-plan risk. In workerd on my laptop, not Cloudflare's edge, warm requests took 1 to 3 ms. The first request in a fresh process took 16 to 23 ms, against a 10 ms limit. Moving some work to startup cut that to 9 to 11 ms. Bundle size (739 KiB of 64 MiB) and startup time are not a concern.

For tests, `@cloudflare/vitest-pool-workers` is now `@cloudflare/vitest-plugin`, which supports Vitest 4.1+ and 5. The MCP Inspector CLI accepts a `--header` flag and tests the older protocol unless told otherwise.

## Recommendation

Use `@modelcontextprotocol/server` directly and skip `agents` and `@hono/mcp`. This project needs one route, an Origin check and a token check, which is little code, and the SDK installs 4 packages instead of about 100.

- Keep the default `legacy: 'stateless'` so Codex can connect.
- Put the Origin and token checks in front of the handler, because the SDK does neither.
- Define schemas at module scope, set `listChanged: false`, and set every annotation explicitly.
- Include the two startup helpers from the start. A merchant could not easily diagnose an Error 1102 on their first tool call.

Before promising that this runs on the free plan, deploy once to a Free account. Connect after an idle period and read `$workers.cpuTimeMs` in Workers Logs. If cold requests still end in `exceededCpu`, replace the SDK on the request path with a small hand-written handler (1 to 3 ms cold in my test) and check it with the official conformance suite.

Test with Vitest 5 and `@cloudflare/vitest-plugin`, driving the Worker in-process with the official client in both protocol modes. In CI, run the Inspector CLI once with `--protocol-era legacy` and once with `modern`.

## Facts

- **Key.** The current MCP specification revision is 2026-07-28, and it made the protocol stateless by removing sessions, the `Mcp-Session-Id` header, the `initialize` handshake and the HTTP GET stream. ([source](https://modelcontextprotocol.io/specification/2026-07-28/changelog), high confidence)
- **Key.** A server that supports only the 2026-07-28 revision fails for clients that still open with `initialize`, and the spec allows one endpoint to serve both kinds of client. ([source](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning), high confidence)
- **Key.** Over Streamable HTTP, an MCP server must validate the `Origin` header on every incoming connection and must answer HTTP 403 when the header is present and invalid. ([source](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http), high confidence)
- **Key.** MCP's OAuth-based authorization is optional: an HTTP server that supports authorization SHOULD follow it, and every server SHOULD authenticate its connections, so the spec does not forbid a simple bearer token. ([source](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), high confidence)
- **Key.** Claude Code 2.1.323 and later asks each HTTP MCP server whether it supports revision 2026-07-28, uses it if so, and otherwise falls back to the older handshake. ([source](https://code.claude.com/docs/en/mcp), high confidence)
- **Key.** OpenAI Codex still uses the older handshake by default: its `mcp_2026_07_28` feature is off in stable release 0.180.0 (2026-12-23), and its default mode sends `initialize` with protocol version 2025-06-18. ([source](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/features/src/lib.rs), high confidence)
- **Key.** The TypeScript SDK is split: v2 is `@modelcontextprotocol/server` and `@modelcontextprotocol/client` (both 2.6.0, 2026-12-17, Apache-2.0), while v1 is `@modelcontextprotocol/sdk` (1.32.3, MIT), a maintenance line that will not support 2026-07-28. ([source](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/README.md), high confidence)
- **Key.** `createMcpHandler(factory)`, imported from `@modelcontextprotocol/server`, works on web-standard Request and Response, builds a fresh server for each request, and by default serves both 2026-07-28 and older clients from the same tool definitions. ([source](https://ts.sdk.modelcontextprotocol.io/v2/serving/web-standard), high confidence)
- **Key.** The SDK's `createMcpHandler` checks neither the Host or Origin header nor any token, so the Worker must do that first, for example with the SDK's `originValidationResponse` and `requireBearerAuth`. ([source](https://ts.sdk.modelcontextprotocol.io/v2/serving/web-standard), high confidence)
- SDK v2 accepts tool schemas from any Standard Schema library that can output JSON Schema: Zod 4 and ArkType work directly, Valibot needs `@valibot/to-json-schema`, plain JSON Schema goes through `fromJsonSchema`, and Zod 3 is rejected. ([source](https://ts.sdk.modelcontextprotocol.io/v2/advanced/schema-libraries), high confidence)
- A tool that declares `outputSchema` must return a matching `structuredContent` value and should repeat it as JSON text for older clients, and SDK v2 validates the value before sending it. ([source](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), high confidence)
- A tool with no annotations counts as writable, destructive and not idempotent (`readOnlyHint` false, `destructiveHint` true, `idempotentHint` false), so read-only tools must set `readOnlyHint: true` explicitly. ([source](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/2026-07-28/schema.ts), high confidence)
- SDK v2's `McpServer` advertises `listChanged: true` by default, which invites clients to hold a notification stream open, and the SDK docs advise setting it to `false` on serverless hosts. ([source](https://ts.sdk.modelcontextprotocol.io/v2/serving/sessions-state-scaling), high confidence)
- **Key.** Cloudflare's `McpAgent`, which needs a Durable Object (Workers Free allows only SQLite-backed ones), is deprecated and feature-frozen, and Cloudflare points stateless servers to `createMcpHandler` from `agents/mcp/server`, which needs no Durable Object. ([source](https://developers.cloudflare.com/agents/model-context-protocol/apis/agent-api/), high confidence)
- Cloudflare's `createMcpHandler` calls the SDK function of the same name and adds exact-path routing (default `/mcp`), CORS headers (wildcard by default), Host and Origin checks, and a helper that exposes the signed-in user. ([source](https://github.com/cloudflare/agents/blob/main/packages/agents/src/mcp/server/handler-stateless.ts), high confidence)
- `agents@0.38.1` with the SDK and zod resolves to 101 packages against 4 for the SDK and zod alone, and the install command in Cloudflare's docs currently fails because it pins server 2.3.1 while `agents@0.38.1` requires `^2.4.0`. ([source](https://www.npmjs.com/package/agents), high confidence)
- **Key.** `@hono/mcp` 0.4.2 depends on SDK v1 (`@modelcontextprotocol/sdk ^1.32.2`), so it needs no Durable Object but can serve only revision 2025-11-25 and older. ([source](https://www.npmjs.com/package/@hono/mcp), high confidence)
- **Key.** Workers Free allows 10 ms of CPU per HTTP request, not counting time spent waiting on D1 or fetch; occasional overruns are tolerated, but a Worker that exceeds the limit consistently is terminated and returns Error 1102. ([source](https://developers.cloudflare.com/workers/platform/limits/), high confidence)
- Since 2026-09-04 the only Worker size limit, on Free and Paid alike, is 64 MiB uncompressed (the old 3 MB compressed Free limit is gone), and top-level startup code has a separate 1-second limit. ([source](https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/), high confidence)
- A six-tool server on SDK v2 bundled to 738.78 KiB (148.03 KiB gzip), or 356.12 KiB (98.12 KiB gzip) minified, and importing Zod as `{ z } from 'zod'` instead of `* as z` raised the unminified size to 1,291.17 KiB. ([source](https://www.npmjs.com/package/@modelcontextprotocol/server), high confidence)
- **Key.** In workerd on a laptop (Intel i7-6600U, not Cloudflare's edge), the first MCP request to a fresh process running the six-tool SDK v2 server used a median of 15.5 to 23.3 ms of CPU depending on the method, against 1.1 to 2.7 ms once warm. ([source](https://www.npmjs.com/package/@modelcontextprotocol/server), high confidence)
- **Key.** On the same laptop, caching JSON Schemas and running one fake session at module scope cut the median cold first-request CPU to 8.9 to 11.3 ms with byte-identical responses, while startup CPU stayed well under 1 second. ([source](https://github.com/modelcontextprotocol/typescript-sdk/issues/3271), medium confidence)
- **Key.** A hand-written handler of about 40 lines, using Zod but not the SDK, used a median of 0.9 to 2.7 ms of CPU on a cold first request and worked with the official client in both protocol modes, though it is not a complete MCP implementation. ([source](https://www.npmjs.com/package/@modelcontextprotocol/client), medium confidence)
- The MCP Inspector CLI (2.21.0) accepts `--header "Name: Value"`, needs Node 22.23.4+, 24.22.1+ or 26.12.1+, and tests only the older handshake unless you pass `--protocol-era modern`. ([source](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector/protocol-eras), high confidence)
- **Key.** On 2026-08-19 Cloudflare renamed `@cloudflare/vitest-pool-workers` to `@cloudflare/vitest-plugin`; the old package is deprecated at 0.23.0, and the new one (1.13.2) accepts Vitest `^4.1.0 || ^5.0.0`, with Vitest itself now at 5.1.2. ([source](https://developers.cloudflare.com/changelog/post/2026-08-19-vitest-plugin/), high confidence)

## Comparison

| Option | Protocol revisions served | Durable Object | Bundle, KiB (gzip) | Cold first request, median CPU ms | Warm, median CPU ms | Verdict |
|---|---|---|---|---|---|---|
| SDK v2 `createMcpHandler` (`@modelcontextprotocol/server` 2.6.0) | 2026-07-28 and older | No | 739 (148) | 15.5–23.3 | 1.1–2.7 | Recommended base |
| Same, plus the two startup helpers in the snippets | 2026-07-28 and older | No | 742 (149) | 8.9–11.3 | 1.1–1.3 | Use this |
| Cloudflare `createMcpHandler` (`agents` 0.38.1) | 2026-07-28 and older | No | 754 (151) | 16.4–25.5 | 1.2–2.6 | Cloudflare's own recommendation; worth it if you want its CORS, Origin and OAuth wiring |
| Cloudflare `McpAgent` (`agents` 0.38.1) | 2025-11-25 and older | Yes (Free allows SQLite-backed ones) | not measured | not measured | not measured | Deprecated, avoid |
| `@hono/mcp` 0.4.2 on SDK v1 | 2025-11-25 and older | No | 926 (179) | 13.9–22.6 | 1.1–2.2 | Avoid for new work |
| SDK v1 web-standard transport (`@modelcontextprotocol/sdk` 1.32.3) | 2025-11-25 and older | No | 878 (168) | 14.1–21.3 | 1.1–2.3 | Maintenance only |
| Hand-written handler, no SDK | Whatever you implement | No | 211 (44) | 0.9–2.7 | 0.4–0.5 | Fallback if cold requests fail on the real free plan |

CPU figures come from workerd 2026-12-17 on an Intel i7-6600U laptop, not Cloudflare's edge. The Free limit is 10 ms per request. Every measured row serves the same six tools from an in-memory store. "Cold" is the first MCP request to a newly started process (20 processes per figure). Each range runs from the cheapest to the most expensive method. Bundle sizes are unminified. The SDK v1 and `@hono/mcp` rows cover the older protocol only.

## Snippets

**src/index.ts: a stateless Worker MCP server with D1, an Origin check and a bearer token. This exact code type-checked (TypeScript 7.1.2) and passed the tests below. It shows two of the six tools.** ([source](https://ts.sdk.modelcontextprotocol.io/v2/serving/web-standard))

~~~
import { createMcpHandler, McpServer, originValidationResponse } from '@modelcontextprotocol/server';
import { env } from 'cloudflare:workers';
import * as z from 'zod/v4'; // not `import { z } from 'zod'`: that form adds about 550 KiB of locale data
import { once, warmUp } from './mcp-startup';

interface Env { DB: D1Database; ADMIN_TOKEN: string }
interface Store { get(id: string): Promise<{ id: string; name: string; price: number } | null>; remove(id: string): Promise<boolean> }

// Schemas live at module scope: the server object is rebuilt for every request, the schemas are not.
const ById = once(z.object({ id: z.string().min(1).max(64) }));
const Product = once(z.object({ product: z.object({ id: z.string(), name: z.string(), price: z.number().int() }) }));
const Deleted = once(z.object({ deleted: z.boolean() }));

function buildServer(store: Store): McpServer {
  // listChanged: false stops clients from holding a notification stream open against the Worker.
  const server = new McpServer({ name: 'store', version: '0.1.0' }, { capabilities: { tools: { listChanged: false } } });
  server.registerTool('get_product', {
    title: 'Get product', description: 'Get one product by id.', inputSchema: ById, outputSchema: Product,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, async ({ id }) => {
    const product = await store.get(id);
    if (!product) return { isError: true, content: [{ type: 'text', text: `No product with id ${id}` }] };
    return { content: [{ type: 'text', text: JSON.stringify({ product }) }], structuredContent: { product } };
  });
  server.registerTool('delete_product', {
    title: 'Delete product', description: 'Permanently delete a product.', inputSchema: ById, outputSchema: Deleted,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }
  }, async ({ id }) => {
    const deleted = await store.remove(id);
    return { content: [{ type: 'text', text: JSON.stringify({ deleted }) }], structuredContent: { deleted } };
  });
  return server;
}

const d1 = (db: D1Database): Store => ({
  get: id => db.prepare('SELECT id, name, price FROM products WHERE id = ?').bind(id).first(),
  remove: async id => (await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run()).meta.changes > 0
});

const handler = createMcpHandler(() => buildServer(d1((env as unknown as Env).DB))); // serves 2026-07-28 and older clients
warmUp(buildServer({ get: async () => null, remove: async () => true }), 'delete_product', { id: 'x' });

async function sameSecret(a: string, b: string): Promise<boolean> {
  const hash = (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/mcp') return new Response('Not found', { status: 404 });
    const badOrigin = originValidationResponse(request, [url.hostname]); // the spec requires this check; the SDK handler does not do it
    if (badOrigin) return badOrigin;
    if (!env.ADMIN_TOKEN || !(await sameSecret(request.headers.get('Authorization') ?? '', `Bearer ${env.ADMIN_TOKEN}`)))
      return new Response('Unauthorized', { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } });
    return handler.fetch(request);
  }
} satisfies ExportedHandler<Env>;
~~~

**src/mcp-startup.ts: my two helpers that move SDK work from the first request to Worker startup. With them, the Worker above used a median of 9.3 ms (server/discover) and 10.1 ms (tools/list) of CPU on a cold first request, on the same laptop.** ([source](https://github.com/modelcontextprotocol/typescript-sdk/issues/3271))

~~~
import { InMemoryTransport, type McpServer, type StandardSchemaWithJSON } from '@modelcontextprotocol/server';

/** Convert a schema to JSON Schema once per isolate instead of once per request. */
export function once<T extends StandardSchemaWithJSON>(schema: T): T {
  const std = schema['~standard'];
  const target = 'draft-2020-12' as const;
  const input = std.jsonSchema.input({ target });
  const output = std.jsonSchema.output({ target });
  return { '~standard': { ...std, jsonSchema: { input: () => input, output: () => output } } } as unknown as T;
}

/** Run one fake session while the Worker starts, so the SDK code is compiled before the first real request. The tool must not do I/O. */
export function warmUp(server: McpServer, tool: string, args: Record<string, unknown> = {}): void {
  void (async () => {
    const [client, side] = InMemoryTransport.createLinkedPair();
    client.onmessage = () => {};
    await server.connect(side);
    await client.start();
    const clientInfo = { name: 'warm-up', version: '0' };
    await client.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo } });
    await client.send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    await client.send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: tool, arguments: args } });
  })().catch(() => {}); // Only an optimisation: never fail startup.
}
~~~

**vitest.config.ts and test/migrate.ts: Workers and D1 tests with migrations applied. Ran with Vitest 5.1.2, @cloudflare/vitest-plugin 1.13.2 and Node 24.24.0.** ([source](https://github.com/cloudflare/workers-sdk/tree/main/fixtures/vitest-plugin-examples/d1))

~~~
// vitest.config.ts
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
  plugins: [cloudflareTest({
    remoteBindings: false,
    wrangler: { configPath: './wrangler.jsonc' },
    miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations') } }
  })],
  test: { setupFiles: ['./test/migrate.ts'] }
}));

// test/migrate.ts
import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
await applyD1Migrations((env as any).DB, (env as any).TEST_MIGRATIONS);
~~~

**test/mcp.test.ts: drives the Worker in-process with the official MCP client in both protocol modes. All 3 tests passed. Requests sent this way have no Host header, so if you add the SDK's hostHeaderValidationResponse, set one in the test or it answers 403.** ([source](https://ts.sdk.modelcontextprotocol.io/v2/testing))

~~~
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { env, exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';

const url = new URL('https://store.example/mcp');
const send = (u: string | URL, init?: RequestInit) => (exports as any).default.fetch(new Request(u, init)) as Promise<Response>;

it.each(['auto', 'legacy'] as const)('serves a client in %s mode', async mode => {
  await (env as any).DB.prepare("INSERT INTO products VALUES ('mug', 'Mug', 1250)").run();
  const client = new Client({ name: 'test', version: '1' }, { versionNegotiation: { mode } });
  await client.connect(new StreamableHTTPClientTransport(url, { fetch: send, requestInit: { headers: { Authorization: 'Bearer test-token' } } }));
  expect(client.getProtocolEra()).toBe(mode === 'auto' ? 'modern' : 'legacy');
  expect((await client.listTools()).tools.map(t => t.name)).toEqual(['get_product', 'delete_product']);
  expect((await client.callTool({ name: 'get_product', arguments: { id: 'mug' } })).structuredContent).toEqual({ product: { id: 'mug', name: 'Mug', price: 1250 } });
  expect((await client.callTool({ name: 'delete_product', arguments: { id: 'mug' } })).structuredContent).toEqual({ deleted: true });
  expect((await client.callTool({ name: 'get_product', arguments: { id: 'mug' } })).isError).toBe(true);
  await client.close();
});

it('rejects a wrong token and a foreign Origin', async () => {
  const post = (headers: Record<string, string>) => send(url, { method: 'POST', body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers } });
  expect((await post({ Authorization: 'Bearer wrong' })).status).toBe(401);
  expect((await post({ Authorization: 'Bearer test-token', Origin: 'https://evil.example' })).status).toBe(403);
});
~~~

**MCP Inspector CLI checks with an auth header. I ran the same flags against a local `wrangler dev` server with Inspector 2.21.0 on Node 24.24.0, using a literal token and a local install instead of npx.** ([source](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector/cli))

~~~
URL=http://127.0.0.1:8787/mcp
AUTH="Authorization: Bearer $ADMIN_TOKEN"

# Older handshake, as Codex uses by default (this is also the Inspector's default)
npx @modelcontextprotocol/inspector@2.21.0 --cli $URL --transport http --header "$AUTH" --protocol-era legacy --method tools/list --format json

# 2026-07-28, as Claude Code uses
npx @modelcontextprotocol/inspector@2.21.0 --cli $URL --transport http --header "$AUTH" --protocol-era modern --method tools/list --strict --format json

# Call a tool. Exit codes: 0 ok, 3 auth failed, 5 the tool returned isError
npx @modelcontextprotocol/inspector@2.21.0 --cli $URL --transport http --header "$AUTH" --method tools/call --tool-name get_product --tool-arg id=mug
~~~

## Still open

- Do cold requests pass on a real Workers Free account? I measured only on a laptop. Cloudflare does not publish how much overrun it tolerates; its metrics page mentions only "rollover CPU time for requests below the CPU limit". One deployment settles it: read `$workers.cpuTimeMs` and `$workers.outcome` in Workers Logs for the first requests after an idle period.
- Does startup CPU count toward the first request's 10 ms? The startup helpers only help if it does not. Cloudflare reports startup time and per-invocation CPU as separate metrics with separate limits, and a comment in the SDK source says module scope runs "outside any request's billed CPU", but I found no Cloudflare page that says so directly.
- How much CPU do D1 calls add per request? The benchmark used an in-memory store. I tried measuring D1 under `wrangler dev`, but its simulator, proxy and logging run in the same processes, so I discarded the result.
- I did not connect Claude Code or Codex to the test server. Their protocol behaviour comes from Claude Code's docs and Codex's source code. Compatibility was tested only with the official TypeScript client and the MCP Inspector.
- Will the SDK fix the per-request cost itself? Issue #3271, asking to define tools once instead of per request, is open. A commenter from the MongoDB MCP server reports that schema conversion took about 49% of their server's CPU. If it is fixed, the `once` helper becomes unnecessary.
- I did not run the official conformance suite (`@modelcontextprotocol/conformance` 0.2.0, MIT). Its README lists no option for sending a header, so it would probably need a test-only route without the token check.
