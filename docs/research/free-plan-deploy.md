# A real deploy to a free Cloudflare account

Done on 28 December 2026 with the store and the MCP server from Task 4, the demo catalog (30 products), a `workers.dev` address and page caching off, which is the default there. Cloudflare confirmed the plan by refusing a paid setting: "CPU limits are not supported for the Free plan" (code 100328).

## What worked

- `npm run provision:cf -- <name>` made the database, both R2 buckets, the KV namespace, the cron trigger, the Worker and its secrets in two minutes, without a question. `npm run deploy` and `npm run mcp:deploy` updated them.
- Setup, storefront, search, cart, demo checkout, Admin, and both tiers of the MCP server.
- KWD and JPY: the storefront, the catalog API, a demo order and the MCP tools agreed on every price. Changing the currency was refused while there were products.
- Traffic: 1,500 page views in five runs, at 5 and 10 a second. Cloudflare refused none. In one run 21 requests failed on the measuring side's own connection, and the same run repeated was clean.
- Page caching, switched on for one test with `cache.enabled: true` and `CANONICAL_ORIGIN` set to the `workers.dev` address. A cached page came back in about 0.1 seconds instead of 1. Switching the design cleared it at once, with no purge error.

## What to know

- **R2 was already on in this account, so its sign-up was not tested.** Cloudflare's docs say R2 needs a subscription, added through a checkout, even for the free amount. Whether that asks for a card is still unconfirmed.
- **Without the R2 buckets the store runs, but uploading a photo answers with a bare error page.** Tested locally, not on a second account.
- **Every Admin save logs `workers_cache_purge_failed` twice.** With caching off there is nothing to purge, so it is harmless.
- **Not tested:** real Stripe, Lightning or OpenNode payments, email, a custom domain, and the Deploy to Cloudflare button.

## CPU time against the 10 ms limit

Most pages fit at the median, but most also go over now and then. Admin settings and login go over every time. Cloudflare allows occasional overruns and says it stops a Worker that is over "consistently" (error 1102). That never happened here, but it is the first thing to check if a busy store on the free plan shows that error. Page caching is the obvious remedy, since a cached page does not run the Worker. It is off by default on `workers.dev` for the reasons in `wrangler.template.jsonc`, and while it is on, Cloudflare counts static files against the daily 100,000 requests too.

| Request | Median CPU | Highest CPU | Over 10 ms |
| --- | --- | --- | --- |
| Catalog, 30 products | 9 ms | 28 ms | 4 of 9 |
| Product page | 7 ms | 18 ms | 3 of 10 |
| Category page | 7 ms | 19 ms | 3 of 12 |
| Search | 6 ms | 12 ms | 1 of 11 |
| Cart, empty | 3 ms | 5 ms | 0 of 12 |
| Catalog API | 4 ms | 7 ms | 0 of 9 |
| llms.txt | 6 ms | 19 ms | 3 of 9 |
| Sitemap | 5 ms | 9 ms | 0 of 14 |
| Checkout, demo payment | 9 ms | 20 ms | 6 of 16 |
| Admin dashboard | 10 ms | 26 ms | 6 of 15 |
| Admin products | 10 ms | 17 ms | 7 of 17 |
| Admin settings | 18 ms | 38 ms | 12 of 12 |
| Admin shipping | 7 ms | 21 ms | 2 of 12 |
| Admin login | 30 ms | 36 ms | 8 of 8 |
| MCP server, any tool | 2 ms | 4 ms | 0 of 53 |

The counts are small because Cloudflare's live log stream passed on only half to two thirds of the events. An earlier run gave the same picture. Login is slow on purpose: hashing the password 100,000 times is what protects it.

To repeat it, see `scripts/measure-cpu.mjs`.
