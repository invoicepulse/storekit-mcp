# Which MCP clients can connect, and how

Checked 27 December 2026 by one research agent. A planned second check of these claims did not run, so open the source before you rely on one. **Key** marks a fact that would change the design if it were wrong.

## Summary

Use the remote shape (A). Every client on the list except ChatGPT web can connect today to a remote Streamable HTTP server with one static bearer token. That includes claude.ai on web and mobile and Claude Desktop, which now accept a fixed token on every plan, Free included. Older advice that they need OAuth is out of date.

ChatGPT web is the only OAuth-only client: it accepts OAuth or no authentication. ChatGPT users still have a route in v0.1, because the ChatGPT desktop app shares Codex's config and can send the token.

The local shape (B) reaches no client that the remote one misses.

Two clients have changed. Cursor is now called Grok Build. Gemini CLI serves only enterprise licences and paid API keys, and individuals were moved to Antigravity CLI. All of them accept static headers.

OAuth can be added later on the same Worker with Cloudflare's library (version 1.5.0), one KV namespace and one compatibility flag, while the static token keeps working. An owner-only approval page that asks for the admin token is workable. KV use fits the free plan for a handful of clients. I did not measure CPU time against its 10 ms limit.

## Recommendation

Build shape A with one static bearer token and skip shape B. B would add a Node.js install for the merchant and lose claude.ai on web and mobile.

In v0.1:
- Keep `/mcp` at a stable URL and check the token in one function.
- Generate the token as hex or base64url. A comma breaks the OAuth library's header check, and two colons trigger a needless KV lookup.
- Answer both the older `initialize` handshake and the 2026-07-28 protocol, because Codex still opens with the older one.
- Document `STOREKIT_TOKEN` as the variable name. Claude Code and Codex both sent it correctly in my test.

Add OAuth only when a merchant asks for ChatGPT web. When you do:
- Show where access will be sent, allow only known redirect hosts (claude.ai, chatgpt.com and loopback), and never approve automatically.
- Store a fingerprint of the admin token in each grant and check it on every request. Changing the admin token does not cancel OAuth sign-ins already granted.
- Route `/authorize` to the Worker first, or the storefront's `index.html` will answer it.
- Measure CPU time on the free plan before release.

## Facts

- **Key.** Custom connectors in claude.ai, Claude Desktop and the Claude mobile app accept a fixed bearer token or API key sent as a request header on the Free, Pro, Max, Ultra, Team and Enterprise plans, so OAuth is not required. ([source](https://claude.com/docs/connectors/building/authentication), high confidence)
- A Claude Free account can add one custom connector, which is enough for a merchant with a single store. ([source](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), high confidence)
- Changing the token on an existing Claude custom connector means removing the connector and adding it again, because its authentication settings cannot be edited. ([source](https://claude.com/docs/connectors/custom/add-unlisted), high confidence)
- **Key.** ChatGPT on the web cannot send a custom API key to an MCP server, so a protected server must offer OAuth to be usable there. ([source](https://developers.openai.com/plugins/build/auth), high confidence)
- OpenAI's pricing page marks Developer mode, the feature that introduced custom MCP servers, as included on Plus, Pro, Business and Enterprise but not on Free or Go, while its Help Center names only Business, Enterprise and Edu for custom MCP servers. ([source](https://chatgpt.com/pricing), medium confidence)
- **Key.** The ChatGPT desktop app, Codex CLI and Codex IDE extension share one config.toml and support local stdio servers and remote HTTP servers with a bearer token, while ChatGPT web does not read that file. ([source](https://learn.chatgpt.com/docs/extend/mcp), high confidence)
- **Key.** In Codex CLI 0.177.4, `codex mcp add` with `--url` and `--bearer-token-env-var STOREKIT_TOKEN` stores only the variable's name in config.toml, and Codex then sends the variable's value as the bearer token. ([source](https://learn.chatgpt.com/docs/extend/mcp), high confidence)
- The Codex CLI and its app-server load `~/.codex/.env` at startup, so a token kept there works without a shell variable, although OpenAI's configuration docs do not mention the file. ([source](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/arg0/src/lib.rs), high confidence)
- **Key.** Claude Code 2.1.357 stores a single-quoted `${STOREKIT_TOKEN}` reference unchanged in .mcp.json and sends the variable's real value when it connects, so the file can be committed. ([source](https://code.claude.com/docs/en/mcp), high confidence)
- Claude Code sends an empty value for certain credential variables, such as NPM_TOKEN and ANTHROPIC_API_KEY, in a remote server's headers, so the store token needs its own variable name. ([source](https://code.claude.com/docs/en/mcp), high confidence)
- Adding the `"tools": ["*"]` field from VS Code's Copilot examples to a shared .mcp.json makes Claude Code 2.1.357 skip that server, so a file used by both clients must leave it out. ([source](https://code.visualstudio.com/docs/agents/reference/mcp-configuration), high confidence)
- VS Code's Copilot harness reads a root .mcp.json with HTTP `headers` and `${NAME}` references, and .vscode/mcp.json now belongs to its deprecated Local harness. ([source](https://code.visualstudio.com/docs/agents/reference/mcp-configuration), high confidence)
- Cursor was renamed Grok Build on 30 November 2026, after SpaceX completed its acquisition of the company in August 2026. ([source](https://grok.com/news/cursor-is-now-grok-build), high confidence)
- The Grok Build desktop app (formerly Cursor) supports stdio and Streamable HTTP servers in .cursor/mcp.json and can fill a static Authorization header from `${env:NAME}`. ([source](https://docs.grok.com/build/agents-window/mcp), high confidence)
- Gemini CLI stopped serving free, Google AI Pro and Google AI Ultra users on 18 June 2026, and Google moved them to Antigravity CLI. ([source](https://github.com/google-gemini/gemini-cli/blob/main/README.md), high confidence)
- Gemini CLI connects to Streamable HTTP servers through `httpUrl` with a `headers` object, and it expands `$VAR_NAME` in any string value of settings.json. ([source](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md), high confidence)
- Antigravity CLI, Google's replacement for individual Gemini CLI users, supports stdio and Streamable HTTP servers and accepts a static bearer header through `agy mcp add --type http -H`. ([source](https://antigravity.google/docs/mcp), high confidence)
- **Key.** A local MCP server installed as a desktop extension works in Claude Desktop and Claude Code but not in Claude on the web or mobile, so the local shape would lose clients that the remote shape keeps. ([source](https://support.claude.com/en/articles/11725091-when-to-use-desktop-and-web-connectors), high confidence)
- **Key.** The Worker's MCP server must still answer the older `initialize` handshake, because Codex 0.180.0 uses protocol version 2025-06-18 by default while the 2026-07-28 MCP specification removed that handshake. ([source](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/rmcp-client/src/protocol_mode.rs), high confidence)
- **Key.** Cloudflare's `@cloudflare/workers-oauth-provider` 1.5.0, published on 17 December 2026 under the MIT licence, needs one KV namespace bound as OAUTH_KV, plus the `global_fetch_strictly_public` compatibility flag if it accepts Client ID Metadata Documents. ([source](https://github.com/cloudflare/workers-oauth-provider/blob/v1.5.0/README.md), high confidence)
- **Key.** In version 1.5.0 the library's `resolveExternalToken` option lets one /mcp route accept both OAuth tokens and the existing static token, although its docs describe this as a compatibility feature outside the normal MCP flow. ([source](https://github.com/cloudflare/workers-oauth-provider/blob/v1.5.0/docs/advanced-configuration.md), high confidence)
- **Key.** Each OAuth token refresh in version 1.5.0 makes at least two KV writes, so a client that refreshed every hour would use about 48 of the free plan's 1,000 daily KV writes. ([source](https://github.com/cloudflare/workers-oauth-provider/blob/v1.5.0/src/oauth-provider.ts), medium confidence)
- **Key.** Workers Free allows 10 ms of CPU time per HTTP request, and Cloudflare says workloads that handle authentication typically use 10 to 20 ms. ([source](https://developers.cloudflare.com/workers/platform/limits/), high confidence)
- **Key.** The library leaves the /authorize page to the application and supplies helpers for building a safe consent page, so a single-owner page that asks for the admin token fits its design. ([source](https://github.com/cloudflare/workers-oauth-provider/blob/v1.5.0/docs/consent-page.md), high confidence)
- With a React single-page app in Workers static assets, opening /authorize in a browser returns index.html instead of running the Worker unless that path is listed in `run_worker_first`. ([source](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/), high confidence)

## Comparison

| Client | Remote HTTP | Static bearer token or custom header | Insists on OAuth for remote | Local stdio | Paid plan needed |
|---|---|---|---|---|---|
| Claude Code | Yes | Yes: `--header`, or `headers` in `.mcp.json` with `${VAR}` | No | Yes | [Yes](https://code.claude.com/docs/en/setup): a paid Claude plan or a Console (API) account |
| Codex CLI, Codex IDE extension and ChatGPT desktop app (one shared config) | Yes | Yes: `bearer_token_env_var`, `http_headers` or `env_http_headers` in `config.toml` | No | Yes | Sources disagree. The [Help Center](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) includes Codex in Free and Go. The [pricing page](https://learn.chatgpt.com/docs/pricing) lists the CLI and IDE extension from Plus, or with an API key |
| Claude Desktop | Yes, as a custom connector called from Anthropic's servers | Yes: choose "API key" when adding the connector, or add a request header | No | Yes: `claude_desktop_config.json` or a `.mcpb` extension | [No](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). Free allows one custom connector |
| claude.ai web and mobile | Yes, the same connector | Yes, the same form | No | No | [No](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). Free allows one custom connector |
| ChatGPT web (custom MCP server, formerly developer mode) | Yes | No: OAuth, no authentication, or a mix of the two | Yes, if the server is protected | Not directly. OpenAI's Secure MCP Tunnel can bridge one | Plus or higher per the [pricing page](https://chatgpt.com/pricing). The [Help Center](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) names only Business, Enterprise and Edu |
| Cursor (renamed Grok Build) | Yes | Yes: `headers` in `.cursor/mcp.json` with `${env:NAME}` | No | Yes | [Free plan exists](https://docs.grok.com/build/agents-window/models-and-pricing) with limited use. I found no stated MCP restriction |
| VS Code Copilot agent mode | Yes | Yes: `headers` in root `.mcp.json` or `~/.copilot/mcp-config.json` with `${NAME}` | No | Yes | [No](https://docs.github.com/en/copilot/get-started/plans): Copilot Free includes MCP |
| Gemini CLI | Yes | Yes: `httpUrl` plus `headers` in `settings.json` with `$VAR` | No | Yes | [Yes](https://github.com/google-gemini/gemini-cli/blob/main/README.md): Gemini Code Assist Standard or Enterprise, or a paid API key |
| Antigravity CLI (Gemini CLI's replacement for individuals) | Yes | Yes: `serverUrl` plus `headers`, or `agy mcp add -H` | No | Yes | [No](https://antigravity.google/pricing): $0 individual tier |

## Snippets

**Claude Code: add the store for a shared project. The single quotes store the variable's name, not its value.** ([source](https://code.claude.com/docs/en/mcp))

~~~
claude mcp add --transport http --scope project store https://their-store.example.workers.dev/mcp \
  --header 'Authorization: Bearer ${STOREKIT_TOKEN}'

# For one person across all their projects, use --scope user instead.
# Set the token in the shell profile, never in the repo:
export STOREKIT_TOKEN='paste-token-here'
~~~

**Claude Code: the .mcp.json that command writes. It is safe to commit. Each user approves the server once when they run claude in the project.** ([source](https://code.claude.com/docs/en/mcp))

~~~
{
  "mcpServers": {
    "store": {
      "type": "http",
      "url": "https://their-store.example.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer ${STOREKIT_TOKEN}"
      }
    }
  }
}
~~~

**Codex: add the store. This always writes to the user's own ~/.codex/config.toml.** ([source](https://learn.chatgpt.com/docs/extend/mcp))

~~~
export STOREKIT_TOKEN='paste-token-here'
codex mcp add store --url https://their-store.example.workers.dev/mcp --bearer-token-env-var STOREKIT_TOKEN
~~~

**Codex: the same entry as a file. Put it in ~/.codex/config.toml, or in .codex/config.toml in the repo to share it. Codex loads the repo file only after the user trusts the project.** ([source](https://learn.chatgpt.com/docs/extend/mcp))

~~~
[mcp_servers.store]
url = "https://their-store.example.workers.dev/mcp"
bearer_token_env_var = "STOREKIT_TOKEN"

# A literal bearer_token = "..." is rejected by Codex, so the secret cannot end up here by mistake.
~~~

**Codex: where to keep the token when Codex is not started from a shell. Works in the current source and in my app-server test, but OpenAI does not document it.** ([source](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/arg0/src/lib.rs))

~~~
# ~/.codex/.env
STOREKIT_TOKEN=paste-token-here
~~~

**Later, OAuth plus the static token on one Worker. A sketch based on the 1.5.0 docs that I have not run. mcpHandler, app and isAdminToken stand for your own v0.1 code.** ([source](https://github.com/cloudflare/workers-oauth-provider/blob/v1.5.0/docs/advanced-configuration.md))

~~~
import { OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { env } from 'cloudflare:workers';

// Must be exactly the URL that clients connect to. PUBLIC_URL is an origin with no trailing slash.
const RESOURCE = `${env.PUBLIC_URL}/mcp`;

export default new OAuthProvider<Env>({
  apiRoute: '/mcp',
  apiHandler: mcpHandler,
  defaultHandler: app, // storefront API plus the /authorize page
  authorizeEndpoint: '/authorize',
  tokenEndpoint: '/oauth/token',
  resourceMetadata: { resource: RESOURCE, authorization_servers: [env.PUBLIC_URL] },
  clientIdMetadataDocumentEnabled: true,
  // Without this, a sign-in ends 30 days after approval even if it is used daily.
  refreshTokenIdleTTL: 30 * 24 * 60 * 60,
  // Keeps the v0.1 static token working on the same URL.
  resolveExternalToken: async ({ token }) =>
    (await isAdminToken(token)) ? { props: { role: 'owner' }, audience: RESOURCE } : null,
});
~~~

**Later, the single-owner approval page. An outline that I have not run.** ([source](https://github.com/cloudflare/workers-oauth-provider/blob/v1.5.0/docs/consent-page.md))

~~~
const oauth = env.OAUTH_PROVIDER;

// GET /authorize
const request = await oauth.parseAuthRequest(req);
if (!isAllowedRedirect(request.redirectUri)) return new Response('Unknown app', { status: 400 });
const details = await oauth.describeConsent(request);
const consent = await oauth.beginConsent(request); // also returns anti-framing headers and a cookie
// Render: details.clientName, details.redirectHost, an admin-token field, and consent.handle.

// POST /authorize
if (!(await isAdminToken(String(form.get('admin_token'))))) return showFormAgain();
const approved = await oauth.approveConsent(req, String(form.get('handle')));
const { redirectTo } = await oauth.completeAuthorization({
  request: approved.request,
  userId: 'owner',
  metadata: {},
  scope: approved.request.scope,
  // Compare this on every request so that changing the admin token also ends OAuth access.
  props: { role: 'owner', adminTokenFingerprint },
});
approved.headers.set('Location', redirectTo);
return new Response(null, { status: 302, headers: approved.headers });
~~~

**Later, the wrangler.jsonc additions for OAuth. Merge these with the existing assets settings.** ([source](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/))

~~~
{
  "compatibility_flags": ["global_fetch_strictly_public"],
  "kv_namespaces": [{ "binding": "OAUTH_KV", "id": "<YOUR_KV_NAMESPACE_ID>" }],
  "assets": {
    "run_worker_first": ["/api/*", "/mcp", "/authorize", "/oauth/*", "/.well-known/*"]
  }
}
~~~

## Still open

- Can ChatGPT Plus and Pro accounts add a custom MCP server today? OpenAI's pricing page says Developer mode is included, its Help Center lists only Business, Enterprise and Edu, and an OpenAI staff post from October 2026 says only "eligible users". I had no account to test with.
- Do the OAuth endpoints and the MCP handler stay under 10 ms of CPU on Workers Free? The library uses SHA-256, HMAC and AES with no slow password hashing, which suggests yes, but I did not deploy or measure it.
- How does claude.ai behave against a real Worker with the API key option? I confirmed it from two Anthropic docs pages but did not test it with an account and a public URL.
- Do the ChatGPT desktop app and the Codex IDE extension read ~/.codex/.env? `codex app-server` did in my test, but I did not test the two apps themselves.
- Does VS Code Copilot load an HTTP entry in .mcp.json that leaves out `tools`? GitHub's project-level example leaves it out, but I did not run Copilot.
- Do the ChatGPT Free and Go plans include the Codex CLI and IDE extension? OpenAI's Help Center and pricing page disagree.
