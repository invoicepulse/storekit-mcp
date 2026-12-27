# Deployment flow and free-plan limits on Cloudflare

A real deploy of the store is written up in [free-plan-deploy.md](free-plan-deploy.md). These notes came before it and before the move to minshop, which keeps photos in R2.

Checked 27 December 2026 by one research agent. A planned second check of these claims did not run, so open the source before you rely on one. **Key** marks a fact that would change the design if it were wrong.

## Summary

The button flow works on the free plan, but Cloudflare split its tooling this month and the choice matters.

The Deploy to Cloudflare button asks for resource names and secrets, and runs `package.json` migrations, only when the repo has a Wrangler config. Repos on the new `cf` CLI get none of that. The default Vite plugin (2.2.3) no longer reads Wrangler config, so a Wrangler repo must pin 1.72.4. Wrangler 4.177.0 refuses the dev machine's Node 20.19.5; it needs 22.19.0 or later.

The merchant ends up with a new repo in their own GitHub or GitLab account, a Worker with its D1 and KV, and a deploy on every push. The repo shares no history with ours, so there is no "Sync fork" button.

The free limits suit a small store: per day, 100,000 Worker requests, 5 million D1 rows read and 100,000 KV reads, with static files unmetered. CPU is the tight one at 10 ms per request.

Photos fit in Workers KV with no card on file: 200 at 200 KB is 40 MB of 1 GB. R2 needs a payment method. `workers.dev` works, including the Cache API, but Cloudflare says it isn't for business-critical projects.

## Recommendation

Build v0.1 on Wrangler: `wrangler` ^4.177.0, `@cloudflare/vite-plugin` ^1.72.4, Node 24. Plan to move to `cf` later.

- Keep the template one self-contained package, and make it public before testing the button.
- Declare D1 by name and KV by binding, without IDs. `deploy` applies migrations, then runs `wrangler deploy`; outside the button, create the database first.
- List `/api`, `/api/*`, `/mcp` and `/.well-known/*` in `run_worker_first`, and return JSON for anything unmatched.
- Leave Workers Cache off: it makes static files count against the daily quota.
- Put photos in KV under content-hash keys with immutable browser caching, and leave R2 out of the default.
- Precompute the catalog into one D1 row, so a page view reads one row instead of hundreds.
- For updates, publish the store logic as an npm package and ship `.github/dependabot.yml`; merging its PR redeploys the store.
- Launch on `workers.dev`, but tell merchants to add a custom domain before sharing links widely.

First task: one real button deploy on a fresh Cloudflare account, checking secrets, migrations and an MCP connection. That flow has the most unknowns, and everything else depends on it.

## Facts

- **Key.** For a repo with a Wrangler config file, the Deploy to Cloudflare button copies the source into the user's GitHub or GitLab account, creates the D1, KV and R2 resources the config names, asks for secrets listed in `.dev.vars.example` or `.env.example`, and builds and deploys with Workers Builds. ([source](https://developers.cloudflare.com/workers/platform/deploy-buttons/), high confidence)
- **Key.** The button's source repo must be public on github.com or gitlab.com, and a subdirectory URL works only if that directory contains everything it depends on, because it becomes the root of the new repo. ([source](https://developers.cloudflare.com/workers/platform/deploy-buttons/#limitations), high confidence)
- **Key.** For repos that use the `cf` CLI (a `cloudflare.config.ts` and no Wrangler file), the button does not ask for resource names or secrets and ignores `package.json` deploy scripts, so D1 migrations do not run during setup. ([source](https://developers.cloudflare.com/workers/platform/deploy-buttons/#repositories-that-use-cf), high confidence)
- **Key.** In the button flow, D1 migrations run only if the repo's `package.json` has a `deploy` script that calls `wrangler d1 migrations apply <BINDING> --remote`, and Cloudflare says to use the binding name because users can rename the database. ([source](https://developers.cloudflare.com/workers/platform/deploy-buttons/#best-practices), high confidence)
- **Key.** In a repo the button created from Cloudflare's `d1-template`, six pushes between 2026-10-11 and 2026-12-16 that each added a D1 migration (0013 to 0018) ended in successful Workers Builds, although Cloudflare's documented build-token permissions list KV and R2 but not D1. ([source](https://github.com/C0curicStudio/d1-template), medium confidence)
- **Key.** All eight button-created repos I compared with their sources (three from ddyy/minshop, five from oddbit/shrtnr) start from one parentless commit by cloudflare[bot], with the user's own D1 and KV IDs filled in and `.github/workflows` removed, so they share no git history with the original. ([source](https://github.com/daguerre-tech/minshop), high confidence)
- **Key.** `.github/dependabot.yml` survives the button's copy, and in all three ddyy/minshop copies I checked Dependabot opened its first update pull requests on the day the repo was created. ([source](https://github.com/daguerre-tech/minshop/pulls), high confidence)
- **Key.** Wrangler's latest version is 4.177.0 (published 2026-12-22), and it requires Node.js 22.19.0 or later and exits with an error on older versions such as the dev machine's 20.19.5. ([source](https://github.com/cloudflare/workers-sdk/blob/main/packages/wrangler/bin/wrangler.js), high confidence)
- **Key.** `@cloudflare/vite-plugin` 2.2.3 (npm `latest`) reads only `cloudflare.config.ts`, so a project configured with `wrangler.jsonc` has to stay on the 1.x line, currently 1.72.4 under the `latest-1` tag, which needs Wrangler ^4.176.1. ([source](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/), high confidence)
- **Key.** Cloudflare made `cf` 1.0 its recommended default CLI on 2026-12-08 and says Wrangler will get maintenance support for 18 months after the `cf` beta ends. ([source](https://blog.cloudflare.com/cloudflare-cf-cli-launch/), high confidence)
- **Key.** On `wrangler deploy`, Wrangler creates a D1 database or KV namespace for any binding that has no ID, but deploys run from GitHub do not write the new ID back to the repo; the feature launched as an open beta in October 2025, and the current docs carry no beta label. ([source](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning), high confidence)
- **Key.** `wrangler d1 migrations apply <BINDING>` targets the local database unless `--remote` is passed, and with `--remote` and no `database_id` (Wrangler 4.102.0 and later) it looks the database up by name and fails if the database has not been created yet. ([source](https://github.com/cloudflare/workers-sdk/blob/main/packages/wrangler/src/d1/utils.ts), high confidence)
- **Key.** With single-page-application fallback on and `run_worker_first` set to `["/api", "/api/*"]`, a browser navigation to an unknown `/api/...` path reaches the Worker, but any path not listed, including `/mcp` and `/.well-known/*`, returns `index.html` with status 200 on GET and 405 on POST. ([source](https://agent-commerce-analytics-template.templates.workers.dev/), high confidence)
- **Key.** Workers Free allows 100,000 requests per day per account, 10 ms of CPU time per request, 50 external subrequests plus 1,000 calls to Cloudflare services per request, and a Worker bundle of up to 64 MiB uncompressed. ([source](https://developers.cloudflare.com/workers/platform/limits/), high confidence)
- **Key.** Static asset requests are free and unlimited on Workers Free, and once the daily request quota is used up they keep being served while paths routed to the Worker return a 429 HTML page. ([source](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), high confidence)
- **Key.** Turning on Workers Cache (`cache.enabled: true`) makes every request to the Worker count at the standard request rate, including static asset requests that are otherwise free. ([source](https://developers.cloudflare.com/workers/cache/#pricing), high confidence)
- **Key.** D1 on the free plan allows 5 million rows read and 100,000 rows written per day, 10 databases of up to 500 MB each and 1,000 queries per Worker invocation, and since 2026-09-01 queries fail with an error after a daily limit is passed until 00:00 UTC. ([source](https://developers.cloudflare.com/d1/platform/pricing/), high confidence)
- **Key.** D1 counts rows scanned rather than bytes, so a catalog stored as one precomputed row (2 MB maximum) costs one row read per page view, while scanning a 1,000-row catalog costs 1,000. ([source](https://developers.cloudflare.com/d1/platform/pricing/#definitions), high confidence)
- **Key.** Workers KV on the free plan allows 100,000 reads and 1,000 writes per day, 1 GB of storage and values up to 25 MiB, and once a daily limit is reached further operations of that type fail with an error. ([source](https://developers.cloudflare.com/kv/platform/pricing/), high confidence)
- **Key.** About 200 product photos of 200 KB each take roughly 40 MB of Workers KV's free 1 GB, and Cloudflare's KV docs name uploaded media assets as a use for KV. ([source](https://developers.cloudflare.com/kv/examples/workers-kv-to-serve-assets/), high confidence)
- **Key.** R2 has a free tier of 10 GB-month but needs an R2 subscription added through a checkout, and activating it from the CLI or an MCP client requires a payment method already on file. ([source](https://developers.cloudflare.com/changelog/post/2026-11-25-activate-pay-as-you-go-cli-mcp/), high confidence)
- The Cloudflare Images free plan covers 5,000 unique transformations a month on images stored elsewhere, new ones beyond that return error 9422 without charge, and since 2026-11-25 transformation URLs also work on `workers.dev`. ([source](https://developers.cloudflare.com/images/pricing/), high confidence)
- **Key.** Cloudflare recommends a route or custom domain for production Workers and describes `workers.dev` as for personal or hobby projects that aren't business-critical, and its terms let it change a `workers.dev` subdomain name for any reason, with an attempt at one week's notice. ([source](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/), high confidence)
- The Cache API works on `workers.dev`: Cloudflare removed the documented restriction in March 2025 because it had already been fixed, and a December 2026 docs change reports successful `put` and `match` tests there. ([source](https://github.com/cloudflare/cloudflare-docs/pull/20411), high confidence)
- **Key.** Browser Integrity Check cannot be turned off on `workers.dev` and rejects some default client User-Agent strings with error 1010 before the Worker runs, so an MCP client that sends one would fail without appearing in the Worker's logs. ([source](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#browser-integrity-check-on-workersdev), high confidence)

## Comparison

**Where to keep product photos (200 photos of 200 KB, about 40 MB)**

| Option | Share of free storage | Payment method needed | Limits that matter | Verdict |
| --- | --- | --- | --- | --- |
| Workers KV | 4% of 1 GB | No | 100,000 reads and 1,000 writes per day; 25 MiB per value; changes can take 60 seconds or more to appear everywhere | Default |
| D1 BLOB | 8% of 500 MB | No | 2 MB per value; BLOBs come back as JavaScript arrays; a database runs one query at a time | Possible, but photo traffic competes with catalog queries and likely costs CPU time |
| R2 | Under 1% of 10 GB | Yes | 1 million writes and 10 million reads per month | Optional upgrade |
| Static assets | No storage charge | No | 20,000 files, 25 MiB each; requests unmetered | Only for photos known at build time, since every change needs a deploy |
| Cloudflare Images storage | Not on the free plan | Yes | Free plan covers only 5,000 transformations per month of images stored elsewhere | Optional resizing on top of KV |

**Which toolchain for the template**

| | Wrangler | `cf` |
| --- | --- | --- |
| Config file | `wrangler.jsonc` | `cloudflare.config.ts` |
| Current version | 4.177.0 | 1.4.0 |
| Vite plugin | 1.72.4 (`latest-1`) | 2.2.3 (`latest`) |
| Node.js | 22.19.0 or later | 22.19.0 or later |
| Button asks for resource names and secrets | Yes | No |
| Button runs the `package.json` deploy script | Yes | No |
| `d1 migrations apply` accepts | Binding or database name | Database ID only |
| Outlook | Maintenance for 18 months after the `cf` beta ends | Recommended default |

## Snippets

**wrangler.jsonc for the template (my adaptation, not run). D1 and KV carry no IDs; the button filled them in for the copies I inspected.** ([source](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/#advanced-routing-control))

~~~
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "my-store",
  "main": "./worker/index.ts",
  "compatibility_date": "2026-12-17",
  "assets": {
    "not_found_handling": "single-page-application",
    // List every path the Worker answers. Anything else gets index.html.
    // "/api/*" does not match "/api", so list both.
    "run_worker_first": ["/api", "/api/*", "/mcp", "/mcp/*", "/.well-known/*", "/photos/*"]
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "my-store", "migrations_dir": "migrations" }
  ],
  "kv_namespaces": [{ "binding": "PHOTOS" }]
}
~~~

**package.json (adapted from Cloudflare's button docs). Pin the Vite plugin: Cloudflare's React tutorial still installs it without a version, which now gets v2. For a first deploy without the button, run `npx wrangler d1 create my-store` first.** ([source](https://developers.cloudflare.com/workers/platform/deploy-buttons/#best-practices))

~~~
{
  "engines": { "node": ">=22.19.0" },
  "scripts": {
    "build": "vite build",
    "deploy": "wrangler d1 migrations apply DB --remote && wrangler deploy",
    "db:migrate:local": "wrangler d1 migrations apply DB --local"
  },
  "devDependencies": {
    "@cloudflare/vite-plugin": "^1.72.4",
    "wrangler": "^4.177.0"
  },
  "cloudflare": {
    "bindings": {
      "ADMIN_TOKEN": {
        "description": "Generate a random string using `openssl rand -hex 32`."
      }
    }
  }
}
~~~

**Worker that answers unknown API paths with JSON (my adaptation, not run). Browser code should still check the content type before parsing, because over-quota and CPU-limit errors come from Cloudflare, not from this code.** ([source](https://developers.cloudflare.com/workers/static-assets/binding/))

~~~
export default {
  async fetch(request, env, ctx): Promise<Response> {
    try {
      // route() is your router; it returns undefined when nothing matches.
      // Never call env.ASSETS.fetch() for these paths: it applies the SPA fallback.
      const response = await route(request, env, ctx);
      return response ?? Response.json({ error: "not_found" }, { status: 404 });
    } catch (error) {
      console.error(error);
      return Response.json({ error: "internal_error" }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
~~~

**Serving a photo from KV (my adaptation, not run). The key is a hash of the file, so browsers can cache it permanently.** ([source](https://developers.cloudflare.com/kv/api/read-key-value-pairs/))

~~~
// GET /photos/<sha256>
const { value, metadata } = await env.PHOTOS.getWithMetadata<{ type: string }>(key, "stream");
if (!value) return Response.json({ error: "not_found" }, { status: 404 });
return new Response(value, {
  headers: {
    "content-type": metadata?.type ?? "application/octet-stream",
    "cache-control": "public, max-age=31536000, immutable",
  },
});
~~~

## Still open

- Can the button's build token always run D1 migrations? The documented permission list omits D1, and the oddbit/shrtnr project warns that the step fails and applies migrations inside the Worker instead. The successful builds I found point the other way, but their logs are private. Test on a fresh account.
- Does the button save the secrets from the setup page before the first build? Wrangler's `secrets.required` setting fails a first deploy when the Worker does not exist yet, so I left it out of the snippets.
- Can R2 be activated in the dashboard without a payment method? The docs require a checkout and say purchases need a payment method, but no page says outright that a $0 R2 subscription is refused without one.
- Do cached `/cdn-cgi/image/...` responses on `workers.dev` count toward the 100,000 daily requests? The docs say cache hits are served without contacting the origin but do not mention the quota.
- Does turning on Workers Cache for a single named entrypoint keep static asset requests free? The docs only describe billing when caching is on in general.
- Can `migrations_dir` point into an npm package under `node_modules`? Wrangler's source resolves the path relative to the config file and excludes nothing, but I did not run it.
- Which User-Agent strings do the Claude, ChatGPT and Codex MCP clients really send? The ones I guessed passed Browser Integrity Check on `workers.dev`, but I did not confirm they are the real values.
- Why did Workers Builds fail on all nine Dependabot pull requests I checked across three ddyy/minshop copies, when later pushes to `main` in one of them succeeded? The cause is not public. Test preview builds in our template, or turn them off.
- How should v0.1 differ from ddyy/minshop? It is an MIT-licensed store on Workers, D1 and R2 that already has a Deploy button and lets merchants run the store over MCP.
