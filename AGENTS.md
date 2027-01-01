# Storefront MCP toolkit

An open-source online store that a merchant runs by talking to an AI assistant. Each merchant deploys their own copy into their own Cloudflare account and sells worldwide. It is built on [minshop](https://github.com/ddyy/minshop) (MIT) and goes further: more designs, switchable without a rebuild, and full store management over MCP. StoreKit MCP is the confirmed v0.1 name.

## One orchestrator, one chat per task

- **The orchestrator chat** plans. It keeps the task list below current and tells the maintainer which chats to open, in what order, which can run in parallel, and what to paste into each. It leaves the building to the other chats.
- **Every other chat does one task**, then stops. The maintainer says which, for example "Do Task 2".
- **This file is the handover.** A new chat starts from its task below, with no summary of earlier chats needed.

## Tasks

Say "task" and use these numbers when talking to the maintainer.

| Task | What | When | Status |
| --- | --- | --- | --- |
| 1 | Bring minshop in and get it running | First | Done |
| 2 | Store designs | After 1, in parallel with 3 and 4 | Done |
| 3 | Run the store from an AI assistant | After 1, in parallel with 2 and 4 | Done |
| 4 | Currencies, and a test on free Cloudflare | After 1, in parallel with 2 and 3 | Done |
| 5 | Finish and get v0.1 ready to publish | After 2, 3 and 4 | Done |
| 6 | Demo photos and descriptions | After 2, alongside 5 and 7 | Done |
| 7 | Checkout and order testing | After 3 and 4, alongside 5 and 6 | Done |
| 8 | Fresh deployment and AI assistant testing | After 5, 6 and 7 merge | Done |
| 9 | Public launch and v0.1 release | After 8 and explicit maintainer approval | Done |
| 10 | Build the official StoreKit MCP website | After 9 | Done |
| 11 | Optional setup and management skills | After 9 | Done |
| 12 | Flagship storefronts and six parallel designs | After 11, remote only | Done |
| 13 | Interactive template demos and setup selection | After 12 | Done |
| 14 | Featured homepages and expanded template demos | After 13 | Done |
| 15 | Feature six live shops on the website homepage | After 14 | Done |
| 16 | Compact setup, custom design guide and styled demo loading | After 15 | Done |

When you finish, set your task's status to Done in your pull request, and add a line under the task with anything the next chat should know.

### Task 1: Bring minshop in and get it running

Details are in GitHub issue #1. A small side job, checking names for the project, runs in its own chat (issue #2).

For the next chats:

- **Start with `docs/codebase.md`.** Use Node 22; on this machine it is in `~/.local/share/node22/bin`, so put that first on your `PATH`. Run `npm ci` and `npm ci --prefix mcp` in your worktree.
- **Clearing the cache always fails locally, and that is harmless.** Local Wrangler has no `cache.purge`, so each Admin save logs `workers_cache_purge_failed`. The save still works: `purgeCacheTags` in `src/features/cache/purge.ts` logs the failure and carries on, and cached pages expire within 10 minutes.
- **`npm run verify` needs port 8791 free.** If the D1 test exits right after printing the Worker log, the port is taken: set `D1_TEST_PORT` to another one.

### Task 2: Store designs

- Let the merchant switch design in Admin → Settings and see it on the next page load, with no rebuild. minshop picks the design at build time in `theme.config.json`. Load only the active design's styles, clear cached pages on a switch, and fall back to the default if the saved design is unknown. Record the approach in `docs/adr/`.
- Add a design built from HyperUI components (MIT, https://github.com/markmead/hyperui; notes in `docs/research/templates.md`), clearly different from minshop's three.
- Add two more designs for different kinds of shop, such as fashion and electronics. Show the maintainer mock-ups before building these two.
- Each design is its own folder in `src/themes/` and follows the contract in `CUSTOMIZING.md`, so subagents can build them in parallel.

Done when all six designs switch in the built store without a rebuild, look right on phone and desktop with visible keyboard focus, and the checks pass. Put screenshots on the pull request.

For the next chats:

- **How switching works** is in `docs/adr/0001-every-build-carries-all-designs.md`. How to change or add a design is in `CUSTOMIZING.md`.
- **For Task 5's MCP tools:** `src/features/design/designs.ts` holds the list, the default and the check for a valid id. It is plain data, so the MCP Worker can import it. Save the `design` setting, then clear the `shell` and `catalog` cache tags, as `save_design` in `src/pages/admin/settings.astro` does.
- **Add `?design=<id>` to any address in `npm run dev`** to see a design without saving it. Stop the dev server before you run tests or a build in the same folder: they clear its package cache, and it starts returning errors.
- **A switch clears cached pages on real Cloudflare.** Task 4 tested it with page caching on: the new design showed on the next page load. Local Wrangler cannot do this.
- **The optional demo catalog includes photos and descriptions**, loaded by the first-run setup wizard.
- **GitHub's checks never start in this repo**: every run so far, Dependabot's included, failed at startup. Until that is solved, run `npm run verify` yourself before you merge.

### Task 3: Run the store from an AI assistant

minshop's MCP server (`mcp/src/index.ts`) covers products and orders only.

- Split that file into one file per area first, with no change in behaviour. Subagents can then add areas in parallel.
- Add tools for store settings, categories, product images, content pages and shipping, with the same validation and cache clearing as Admin. Allow hiding or deleting a product.
- Deletes affect one named item at a time and are marked destructive.
- Payment, email and other secret keys stay in Admin: a tool may say whether one is set, never its value.
- If images can be fetched from a URL, limit type and size, and block private and internal addresses.

Done when a store can be filled and set up over MCP and the changes show in the storefront, visitors without the token cannot see or call these tools, and the checks and `/security-review` pass.

For the next chats:

- **Operator tools run inside the storefront Worker**, not in `mcp/`. The reasons are in `docs/adr/0003-operator-tools-run-inside-the-storefront.md`, and `docs/codebase.md` has the recipe for adding one ("An operator tool").
- **Design and currency tools (Task 5):** the design fits in `update_store_settings`. Its rules live in `src/features/settings/update.ts`, shared with Admin, and it already clears the right pages. Give the currency its own tool, because `setStoreCurrency()` saves by itself. When shipping rates are already saved they keep their numbers, so ¥5 where it said $5: say so in the answer, as Admin does. Then take both out of "set in Admin" in the README and `mcp/src/tools/settings.ts`.
- **Deploying (Task 5):** deploy the storefront before the MCP Worker, which now links to it by name. The MCP server Task 4 deployed is the old one, so these tools have not run on real Cloudflare yet. Look first at whether a change over MCP clears cached pages, whether `upload_media` with a `url` works (it does on this machine), and how much CPU a 2.5 MB base64 image takes.
- **The five shopping tools still ignore a field they do not know**, such as `qty` for `quantity`, as minshop's did. Only the operator tools refuse one.

### Task 4: Currencies, and a test on free Cloudflare

- Let the merchant choose a currency in the setup wizard and Admin → Settings; minshop sets it in `src/config.ts`. Use it everywhere prices are shown or charged, including the MCP server's prices.
- Offer the currencies Stripe supports, including no-decimal (JPY) and three-decimal (KWD) ones. Block a currency change once products or orders exist, with a clear message. Past orders keep the currency they were paid in.
- Deploy the store and MCP server with demo data to the maintainer's free Cloudflare account. The maintainer signs in; stop and ask if anything needs a payment card. Measure CPU time against the free plan's 10 ms limit (notes in `docs/research/cf-deploy.md`).

Done when USD, JPY and KWD stores show correct prices and send correct amounts to checkout, covered by tests, and the pull request says what worked and what failed on free Cloudflare.

For the next chats:

- **There is no default currency to fall back on.** `getConfig().currency` is gone and `formatPrice` needs a currency. Use `requestCurrency(locals)` for live prices and the order's own currency for anything paid. `docs/adr/0002-*.md` has the reasons.
- **Tools that save prices or shipping** pass the store currency along: `createProduct` and `saveRuntimeShippingConfig` refuse when it has just changed. `src/features/currency/amounts.ts` checks amounts sent over MCP, and `mcp/src/money.ts` explains the unit to an assistant.
- **Task 5's currency tool** should call `setStoreCurrency()` and pass on its message. It returns why a change was refused.
- **Free Cloudflare works**, measured in `docs/research/free-plan-deploy.md`. Still open for Task 5: an account that has never switched R2 on, where photo uploads would fail with a bare error page.

### Task 5: Finish and get v0.1 ready to publish

- Add MCP tools to switch design and to read and set the currency, following Admin's rules.
- Keep StoreKit MCP unless the maintainer chooses another name. Keep the credit to minshop.
- Rewrite the README: what it is, screenshots, the shortest setup path, connecting an AI assistant, and what is untested.
- Follow that setup path from scratch on a free Cloudflare account and fix what breaks.
- Leave enabling private vulnerability reporting to Task 9. Update `SECURITY.md`.
- Run `/code-review` against `docs/brief.md`, `/security-review` on the whole repo, and check Git history for secrets and personal details. Draft the release notes.

Done when a new store has been deployed by following only the README. Making the repo public and publishing the release wait for the maintainer's yes.

For the next chats:

- **Task 5 evidence is in `docs/research/task5-release-rehearsal.md` and `docs/research/task5-review.md`; the draft release notes are `docs/releases/v0.1.0.md`.** The new store was deployed from the README and then removed with the maintainer's approval. `npm run verify` passed. Task 8 still needs to repeat this after Tasks 6 and 7 with real AI clients.
- **Task 7 closed the shared-cart variant gap.** Every product with active variants needs a valid selected variant in shared cart resolution, not only direct buy-now. The crafted-cookie rejection and valid-cart checkout are covered in `test/integration/demo-checkout.mjs`.
- **Tasks 8 and 9 have launch gates from Task 5.** First-run setup needs a merchant-only bootstrap credential or verified Access; Admin-access changes wait for the maintainer. GitHub still serves the three old merge objects containing personal email, so purge them or use an approved fresh repository before publication. Both production dependency audits also need triage and compatible updates with permission; details and SHAs are in `docs/research/task5-review.md`.
- **Large base64 uploads work but are expensive on the free plan.** One 2.5 MiB upload measured 60 ms CPU. URL upload and MCP cache invalidation worked on Cloudflare.

### Task 6: Demo photos and descriptions

Give all 30 demo products realistic descriptions and matching, optimized images licensed for redistribution. Record sources and licences. Own demo seeds, assets and their tests. Leave Task 5’s README and Task 7’s checkout work alone. Preserve existing product identifiers, prices and merchant data.

Done when a fresh demo shows the images and descriptions across all six designs on phone and desktop, and empty setup still works. Share screenshots for Task 5. Use D1_TEST_PORT=8796.

For the next chats:

- **Use the first-run setup wizard for the complete demo.** It copies the bundled photos from `public/demo-products/` into R2 before linking them in D1. Direct execution of `seed-demo.sql` seeds the text catalog only.
- **Sources and licences** are in `docs/demo-assets.md`; `docs/demo-assets.json` records exact URLs, hashes, dimensions and copy. `npm run check:demo` validates all 30, and `npm run test:demo` also builds and checks D1/R2 seeding, failed-asset rollback, empty setup and image delivery.
- **Twenty-four screenshots are attached to the Task 6 thread and linked from the pull request**, covering all six designs on desktop and phone, catalog and product-detail pages, for Task 5's README.
- **Task 8 must verify demo setup on real Cloudflare.** The R2 upload path is tested locally against the built Worker, but has not run on a deployed store.

### Task 7: Checkout and order testing

Independently test checkout, shipping, inventory, order management and refunds, including USD, JPY and KWD. Use isolated test data, demo checkout and Stripe test mode only. Never charge real cards, contact customers or commit credentials. If Stripe access is missing, continue local tests and report the gap.

Own regression tests and focused fixes for confirmed checkout and order bugs. Coordinate changes to shared files with Task 5. Leave demo seeds and README alone. Use D1_TEST_PORT=8797. Record tested flows, failures, fixes and untested cases in the PR.

For the next chats:

- `test/integration/demo-checkout.mjs` and `test/integration/order-management.mjs` cover the built-Worker checkout, guest order, Admin fulfillment and USD/JPY/KWD refund boundaries; the refund and MCP suites cover replay and operator fulfillment. `D1_TEST_PORT=8797 npm run verify` passed on 29 December 2026.
- No Stripe test-mode credentials were available, so no real Stripe API calls ran. Task 8 should test a partial Stripe refund followed by Admin's remaining-refund action and deployed webhook redelivery; local tests use a fake Stripe adapter and signed test events only.

### Task 8: Fresh deployment and AI assistant testing

After Tasks 5–7 merge, follow the final README from scratch on free Cloudflare. Stop if a card is required. Connect real AI clients and verify authenticated store management, design and currency changes, product images, storefront updates and a demo order. Check Task 7’s outstanding gaps. Report clients tested and any blockers, fix release blockers and retest before signing off.

For the next chats:

- **Task 8 evidence is in `docs/research/task8-fresh-deployment.md`.** Claude Code 2.1.358 and Codex 0.180.0 passed authenticated management and buyer flows on the final free-Cloudflare deployment. All 30 demo images, design/currency changes, a paid demo order and fulfillment passed; `npm run verify` passed with 92 files / 1,438 tests. The disposable resources were deleted and absence was verified.
- **First-run production setup now requires `ADMIN_SETUP_TOKEN`.** Provisioning writes a mode-600 `.instances/<slug>.setup-token` file to keep for password resets. Existing Admin sessions and verified Access are unchanged. Teardown removes both Workers and verifies every resource absent, retaining recovery metadata on failure.
- **Task 9 completed the launch-only gates:** historical GitHub email objects, dependency-audit triage, release approval and private vulnerability reporting. Stripe test payments/refunds/webhooks, first-time R2 activation, real email/other payment providers and the Deploy button remain untested.

### Task 9: Public launch and v0.1 release

After Task 8, confirm the name and review release notes, licences, security reporting and privacy. Resolve historical Gmail exposure including GitHub PR references before publication. Obtain explicit maintainer approval before making the repo public or publishing a release. Enable private vulnerability reporting once public, verify it and the public setup links, then publish the approved release.

For the next chats:

- **v0.1.0 is public:** https://github.com/invoicepulse/storekit-mcp-release/releases/tag/v0.1.0. Task 9 evidence is in `docs/research/task9-launch.md`; the release tag targets `3f778d2aa01dd69cfe04efeefa2b766c6295514a` and private vulnerability reporting is enabled.
- **Keep the release repository PR-free until GitHub private-email behavior is verified.** Review in the private integration repository and fast-forward noreply commits, following `docs/adr/0004-keep-the-release-repository-free-of-pr-objects.md`. Never push `refs/t3/*`.
- **Still untested:** real Stripe payments/refunds/webhooks, other payment providers, real email, first-time R2 activation, custom domains and the Deploy button. The six remaining root production-audit entries are build-time SVGO-chain findings; the MCP production audit is zero.

### Task 10: Build the official StoreKit MCP website

The standalone site, six responsive storefront previews and assistant walkthrough are in `website/`. See `website/README.md` for build and deployment. Confirm the domain and any paid hosting with the maintainer before launch.

### Task 11: Optional setup and management skills

Edit the skills in `.agents/skills/`. Claude Code discovers them through relative links in `.claude/skills/`. The setup skill uses the existing provisioning and demo checkout paths. The management skill uses the authenticated operator tools.

### Task 12: Flagship storefronts

Design 01 Stillwell and 02 Dotparade have shipped. Both mockups were approved on desktop and phone for the homepage, collection and product page. 04, 05, 06, 09, 10 and 11 were developed in parallel and integrated together. Skip 03, 07, 08 and 12. Design numbers are independent of task numbers.

- Start each design chat with [the registry](docs/designs/README.md), its numbered brief, CUSTOMIZING.md and the Admin design switch. Stage each design separately in parallel. Use one remote checkout for integration and verification. For Task 12 only, design chats stage a folder and send notes. They do not claim branches or open PRs. The coordinating chat alone owns the checkout, branch, registration, test runs, batch PR and merge. This replaces the general branch, worktree and self-merge rules below. Never clone, install, build or test StoreKit on the maintainer’s device.
- Study reference stores for shopping patterns. Create original designs using existing settings and Astro controls. Preserve design IDs, merchant data, cart and checkout. For new imagery use Neon gemini-nano-banana-3 first, then licensed Pexels assets. Never use ChatGPT image generation or put secrets in handoffs.
- Verify switching without rebuilding, keyboard focus, mobile menus, variants, sold-out and sparse catalogs and a no-charge demo order. Include phone and desktop captures, a README preview and verification results.
- 01 Stillwell and 02 Dotparade are complete. Keep the saved ID `tutti` for Dotparade. Use original public names distinct from references in Admin, previews, documentation and pull requests. The regression test in test/integration/flagship-designs.mjs exercises the built Worker. Extend its design list as designs ship.

### Task 13: Interactive template demos

All 14 templates have static, interactive previews under `/demo/<slug>/`. See [website/README.md](website/README.md) for the build, browser checks and catalog assets. Public slugs can differ from saved design IDs. Keep both in sync when adding a design. Confirm the domain before launch.

### Task 14: Featured homepages and expanded template demos

Choose Featured storefront in Admin → Settings → Home page. The default stays Product list. See CUSTOMIZING.md for the optional opening component and product description sections. Run website:build and the browser checks in website/README.md after changing a preview.

### Task 15: Homepage showcase

Edit featuredShops in website/demo/preview.mjs to change the five picks. The gallery and setup selector still include every registered design.

### Task 16: Homepage and demo loading

The sixth tile opens the custom design guide. The Copy button uses the complete prompt, independent of the preview height. The exported demo styles set --demo-visible to reveal the shop when its theme loads. Check both cold loads and navigation after changing the exporter.

## Keep the maintainer posted

- **Do your one task, then stop and report**: what is done, what is not, and what should go to another chat.
- **Report at least every 10 minutes while working**, in a line or two: what just finished, what is next.
- **Being given a task is the go-ahead to finish that task.** Anything beyond it that could run longer than 10 minutes needs a yes first, with an estimate.
- **Give every background job and subagent a 10-minute limit.** At the limit, stop it and report what it produced.
- **Research only what blocks the task.** Answer it with a quick check of the code or official docs, then build.

## Subagents and skills

- **Use only Kimi K3.2 Flash on Fireworks Nexus for every subagent.** In T3 call `delegate_task` with `target` set to `{"providerInstanceId":"codex_fireworks_nexus","model":"accounts/fireworks/models/kimi-k3p2-flash","options":{"reasoningEffort":"max"}}`.
- **Set every subagent explicitly to maximum reasoning.** Fireworks Nexus exposes its highest setting as `max`. Use it for every subagent, including simple assignments, regardless of the parent chat’s reasoning setting. If this exact profile, model or setting is unavailable, report it and do not substitute.
- **Run subagents in parallel** when a task has independent parts, such as separate files, or code and its review. Give each its own files to change. Do small or sequential work yourself.
- **Use a skill when it fits the work**, and carry on without one when it would not help. `/ask-matt` maps which skill suits which situation. Usual fits: `/implement` for a task, `/tdd` for logic, `/impeccable` for storefront design, `/diagnosing-bugs` for a stubborn bug, `/code-review` before merging, `/security-review` for admin access, payments and MCP tokens.
- Some skills only run when the maintainer types them. When one of those would help, say which and why.

## Read before you

- **plan or change a task**: `docs/brief.md`, the goal, scope and decisions.
- **edit code**: `docs/codebase.md`, minshop's map of the code: commands, architecture, invariants, recipes and known traps.
- **name something or revisit a choice**: `CONTEXT.md` (the glossary) and `docs/adr/` (decisions and their reasons), where they exist.
- **rely on a Cloudflare or MCP limit**: `docs/research/`, first-pass notes that nobody has double-checked. They predate the move to minshop, so where they disagree with the working code, follow the code.

## Working alongside other chats

Several chats work on this repo at once, some in Claude Code and some in Codex, and none can see another's transcript. The repo is the only shared memory.

- **Before starting, run `git fetch` and look for an existing `task/<number>-...` branch or pull request for your task.** If there is one, another chat has it: stop and tell the maintainer. Otherwise push your branch straight away to claim the task.
- **Build in your own worktree**, on a branch named `task/<number>-<slug>` cut from the latest `origin/main`. Finish with a pull request. (Exception: **Task 12** works remote-only in the single existing checkout — see Task 12.)
- **Keep disk use small; this machine is nearly full.** Check `df -h /` before installing. Get packages by copying another worktree's `node_modules` with `cp -al`, which shares the files, then run `npm install` only if the versions differ. Use one working copy per task, and put screenshots, logs and test stores in one folder, `/tmp/task-<number>/`.
- **Clean up before your final report**: stop the servers you started, then delete your `/tmp/task-<number>/` folder and any extra worktrees whose work is committed. Remove your main worktree once its pull request is merged. Touch only what your own chat created.
- **Write down what you settle, in the same piece of work.** A term goes in `CONTEXT.md`, a hard-to-reverse choice in `docs/adr/`, a change of scope in `docs/brief.md`.
- **When you find work outside your task**, mention it in your report and carry on. The orchestrator decides where it goes.
- **Merge your own pull request** once tests and code review pass. Changes to admin access or the database wait for the maintainer.

## Rules for this project

- **Everything committed here becomes public, history included.** Tokens, real merchant or customer data, and the maintainer's personal details stay out of the repo and its issues.
- **Credit what we reuse.** minshop is credited in the README and its licence notice stays in the repo. Adapted template code keeps its licence notice, and `THIRD_PARTY_NOTICES.md` records its source and commit.
- **Describe only what works.** The README, the storefront and the tool descriptions claim only what has been tested, and say what has not.
- **Build for every country.** Currencies, addresses, phone numbers and dates work worldwide.

## Agent skills

### Issue tracker

The task list above is the plan. GitHub issues are for bug reports and requests, handled with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single context: one `CONTEXT.md` and one `docs/adr/` at the root. See `docs/agents/domain.md`.
