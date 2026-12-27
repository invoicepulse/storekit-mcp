import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpAgent } from 'agents/mcp';
import { secureEqual } from './auth';
import { registerOrderTools } from './tools/orders';
import { registerProductTools } from './tools/products';
import { registerShopTools } from './tools/shop';

/**
 * Which tool tier a session was opened in. Decided once by the fetch handler
 * and carried into the Durable Object as props, so it cannot change mid-session:
 * a buyer session stays a buyer session for its lifetime.
 */
export interface SessionProps extends Record<string, unknown> {
  operator: boolean;
}

/**
 * minshop MCP server — lets an assistant operate the store (read orders/products,
 * create/update products, fulfill orders) over the same D1 the storefront uses.
 * Stateless tools; the McpAgent Durable Object only holds the MCP session.
 *
 * Version 2.0.0: breaking identifier change — all tools take and return
 * prefixed public IDs (prod_/ord_/rfnd_…); numeric row IDs are rejected.
 */
export class StoreMcp extends McpAgent<Env, Record<string, never>, SessionProps> {
  server = new McpServer({ name: 'minshop', version: '2.0.0' });
  initialState = {};

  async init() {
    // Buyer tier: always registered, no token required.
    registerShopTools(this.server, this.env);

    // Operator tier: only when a valid MCP_TOKEN was presented.
    if (!this.props?.operator) return;
    registerProductTools(this.server, this.env.DB);
    registerOrderTools(this.server, this.env.DB);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/mcp')) {
      // Two tiers, decided here and carried into the session as props.
      //
      // No Authorization header  -> buyer tier: browse + checkout, public data only.
      // Valid Bearer MCP_TOKEN   -> operator tier: adds order/revenue reads and writes.
      // Invalid Bearer           -> 401, NOT a silent downgrade. A client that meant
      //                             to authenticate must not quietly get fewer tools
      //                             and discover it as "tool not found" three calls later.
      //
      // MCP_TOKEN unset means the operator tier is unavailable — the store can still
      // sell to agents. That is a deliberate change from failing the whole server
      // closed: the buyer tier exposes nothing the public JSON API does not.
      const auth = request.headers.get('Authorization');
      let operator = false;
      if (auth) {
        const expected = env.MCP_TOKEN;
        if (!expected) {
          return new Response('Operator tools unavailable: MCP_TOKEN is not set.', { status: 503 });
        }
        if (!(await secureEqual(auth, `Bearer ${expected}`))) {
          return new Response('Unauthorized', { status: 401 });
        }
        operator = true;
      }

      // Throttle the buyer tier. This Worker is the ONLY component that sees the
      // real client: buyer tools proxy the storefront over public HTTPS without
      // forwarding cf-connecting-ip, so the storefront's per-IP limiter collapses
      // every MCP buyer into one bucket — which both fails to throttle any single
      // caller and lets one of them 429 all the others. Limit here, where the
      // address is real. Operator sessions hold a secret and are not throttled.
      if (!operator && env.MCP_RATE_LIMITER) {
        const client = request.headers.get('cf-connecting-ip')?.trim() || 'unknown-client';
        try {
          const { success } = await env.MCP_RATE_LIMITER.limit({ key: `mcp:${client}` });
          if (!success) {
            return new Response('Too many requests. Try again shortly.', {
              status: 429,
              headers: { 'retry-after': '60', 'cache-control': 'no-store' },
            });
          }
        } catch {
          // A limiter outage must not take the store offline; the storefront's
          // own checkout limiter is still downstream of every buyer purchase.
        }
      }

      // The SDK reads session props off the ExecutionContext (the same channel the
      // Workers OAuth Provider uses). Cloudflare's types declare `props` readonly,
      // so assign through Object.assign rather than casting the readonly away.
      Object.assign(ctx, { props: { operator } satisfies SessionProps });
      return StoreMcp.serve('/mcp', { binding: 'STORE_MCP' }).fetch(request, env, ctx);
    }

    return new Response(
      'minshop MCP server — POST /mcp (streamable HTTP). Browse and checkout need no ' +
        'auth; operator tools need Authorization: Bearer <MCP_TOKEN>.',
      { status: 404 },
    );
  },
} satisfies ExportedHandler<Env>;
