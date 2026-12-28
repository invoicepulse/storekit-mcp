# Task 5 release rehearsal

Done on 29 December 2026 on the maintainer's existing free Cloudflare account. The store and MCP Worker were new and independent of the Task 4 deployment. This note deliberately leaves out the `workers.dev` address, admin password and MCP token.

## README path

Starting from the Task 5 working tree and the commands in the rewritten README:

1. `npm run provision:cf -- storekit-task5` created a D1 database, public-image and private-file R2 buckets, the storefront Worker and its two secrets.
2. The setup wizard saved a store name, UTC, USD and an admin password. Setup answered 303; the storefront and signed-in Admin answered 200; anonymous Admin redirected.
3. The README's `sed` command rendered `mcp/wrangler.jsonc` from the provisioning metadata. `wrangler secret put MCP_TOKEN` and `npm run mcp:deploy` created and deployed the companion Worker.
4. Page caching and `CANONICAL_ORIGIN` were then enabled only on this disposable instance to test invalidation. The default deployment keeps caching off on `workers.dev`.

No payment card or new paid setting was requested. R2 was already active on this account, so first-time R2 activation remains untested.

## Remote MCP checks

A small streamable-HTTP client called the deployed endpoint directly, rather than using a specific assistant app. All nine checks passed on the final run:

- A wrong token answered 401. A buyer session listed exactly the five shopping tools; the operator session included the management tools.
- After two storefront requests produced a cache HIT for Classic, `update_store_settings` selected Lab. The next request was a MISS with Lab's stylesheet, and the following request was a cached HIT for Lab.
- `set_store_currency` changed USD to JPY and reported the shipping warning. A saved 500-minor-unit rate became 5 and its 5000 threshold became 50. Repeating the same currency was a no-op, an unsupported code was refused, and `get_store_settings` agreed throughout.
- A product created in JPY over MCP made a USD change fail with Admin's product-lock message. Deleting it allowed the currency to change back.
- `upload_media` fetched a public HTTPS image from minshop's public GitHub repository, stored it and served it with the detected image type.
- Three separate 2,621,440-byte base64 images (2.5 MiB) uploaded and were served with the exact stored byte count. The rehearsal images were then deleted over MCP.

The test fixture used JPEG bytes with a `.png` filename. The server correctly detected JPEG from the bytes rather than trusting the name. The first two rehearsal scripts wrongly assumed PNG; correcting those assertions did not involve an application change.

## CPU observations

`wrangler tail` drops many events, so these are observations, not reliable medians. No request ended as `exceededCpu`.

- One of the three maximum-size base64 uploads produced a 60 ms stateless-Worker event. The other two events were not delivered by the tail.
- The URL upload produced 3 ms and 8 ms events in two runs.
- One design update produced a 14 ms event. Other management calls in the final run were mostly 2–9 ms.

A 2.5 MiB base64 upload works, but its measured CPU is well above the free plan's 10 ms per-request target. A merchant should prefer a public HTTPS source when one is available, and a busy store should not assume the free plan will tolerate repeated maximum-size base64 uploads. These checks did not establish a safe sustained rate.

## Publication gates still open

- Real Stripe, Lightning and OpenNode payments, real email, a custom domain, the Deploy to Cloudflare button and a specific AI assistant app remain untested.
- The repository stays private and no GitHub release is published without the maintainer's approval.
- GitHub private vulnerability reporting still has to be enabled when the repository goes public.
- The reachable tracked history contains no usable secrets or real customer data. Visual review covered 56 unique historical image blobs and found no actionable private data. Current `main` already uses replacement merge commits without the maintainer's personal email, and the three old merge objects were absent from remote pull-request refs. However, GitHub's API still returned all three old commits on 29 December 2026. Before publication, GitHub must purge those objects or the maintainer must approve a fresh sanitized repository; changing current branch history alone is insufficient.
