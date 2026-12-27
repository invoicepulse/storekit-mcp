import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpAgent } from 'agents/mcp';
import { secureEqual } from './auth';
import { registerCategoryTools } from './tools/categories';
import { registerImageTools } from './tools/images';
import { registerMenuTools } from './tools/menus';
import { registerOrderTools } from './tools/orders';
import { registerPageTools } from './tools/pages';
import { registerProductTools } from './tools/products';
import { registerSettingsTools } from './tools/settings';
import { registerShippingTools } from './tools/shipping';
import { registerShopTools } from './tools/shop';

const newServer = () => new McpServer({ name: 'minshop', version: '2.1.0' });

/**
 * minshop MCP server: lets an assistant shop the store, or run it.
 *
 * There is one class per tier, each with its own Durable Object namespace, and
 * the token decides which one every request goes to. So a session cannot carry
 * operator tools to someone without the token: a session ID from one tier means
 * nothing in the other. The Durable Objects only hold MCP sessions.
 *
 * All tools take and return prefixed public IDs (prod_/ord_/rfnd_…); numeric row
 * IDs are rejected.
 */
export class StoreMcp extends McpAgent<Env> {
  server = newServer();
  initialState = {};

  /** Buyer tier: open to anyone, no token. */
  async init() {
    registerShopTools(this.server, this.env);
  }
}

export class OperatorMcp extends McpAgent<Env> {
  server = newServer();
  initialState = {};

  /** Operator tier: reached only with a valid MCP_TOKEN. */
  async init() {
    registerShopTools(this.server, this.env);
    registerProductTools(this.server, this.env);
    registerImageTools(this.server, this.env);
    registerCategoryTools(this.server, this.env);
    registerPageTools(this.server, this.env);
    registerMenuTools(this.server, this.env);
    registerSettingsTools(this.server, this.env);
    registerShippingTools(this.server, this.env);
    registerOrderTools(this.server, this.env.DB);
  }
}

/** True when this caller has used up its requests for now. */
async function overLimit(request: Request, env: Env): Promise<boolean> {
  // This Worker is the ONLY component that sees the real client: buyer tools proxy
  // the storefront over public HTTPS without forwarding cf-connecting-ip, so the
  // storefront's per-IP limiter collapses every MCP buyer into one bucket — which
  // both fails to throttle any single caller and lets one of them 429 all the
  // others. Limit here, where the address is real.
  if (!env.MCP_RATE_LIMITER) return false;
  const client = request.headers.get('cf-connecting-ip')?.trim() || 'unknown-client';
  try {
    return !(await env.MCP_RATE_LIMITER.limit({ key: `mcp:${client}` })).success;
  } catch {
    // A limiter outage must not take the store offline; the storefront's own
    // checkout limiter is still downstream of every buyer purchase.
    return false;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/mcp')) {
      // Two tiers, decided afresh on every request:
      //
      // No Authorization header  -> buyer tier: browse + checkout, public data only.
      // Valid Bearer MCP_TOKEN   -> operator tier: adds everything that runs the store.
      // Invalid Bearer           -> 401, NOT a silent downgrade. A client that meant
      //                             to authenticate must not quietly get fewer tools
      //                             and discover it as "tool not found" three calls later.
      //
      // MCP_TOKEN unset means the operator tier is unavailable — the store can still
      // sell to agents. That is a deliberate change from failing the whole server
      // closed: the buyer tier exposes nothing the public JSON API does not.
      const auth = request.headers.get('Authorization');
      if (auth && !env.MCP_TOKEN) {
        return new Response('Operator tools unavailable: MCP_TOKEN is not set.', { status: 503 });
      }
      const operator = auth !== null && (await secureEqual(auth, `Bearer ${env.MCP_TOKEN}`));

      // A valid token is not throttled. A wrong one is, so it cannot be guessed at speed.
      if (!operator && (await overLimit(request, env))) {
        return new Response('Too many requests. Try again shortly.', {
          status: 429,
          headers: { 'retry-after': '60', 'cache-control': 'no-store' },
        });
      }
      if (auth && !operator) return new Response('Unauthorized', { status: 401 });

      const tier = operator
        ? OperatorMcp.serve('/mcp', { binding: 'OPERATOR_MCP' })
        : StoreMcp.serve('/mcp', { binding: 'STORE_MCP' });
      return tier.fetch(request, env, ctx);
    }

    return new Response(
      'minshop MCP server — POST /mcp (streamable HTTP). Browse and checkout need no ' +
        'auth; operator tools need Authorization: Bearer <MCP_TOKEN>.',
      { status: 404 },
    );
  },
} satisfies ExportedHandler<Env>;
