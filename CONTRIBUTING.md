# Contributing

Bug reports, documentation fixes, accessibility improvements, storefront
designs, and MCP fixes are welcome. If you are new to the project, start with an
[open issue](https://github.com/invoicepulse/storekit-mcp/issues) or try the
[local quick start](README.md#quick-start-local) and improve a step you found
unclear.

## Set up a local store

Use Git, npm, and Node 22.23.4 or newer on the Node 22 release line. Fork the
[public repository](https://github.com/invoicepulse/storekit-mcp), clone your
fork, and create a branch from its default branch. From the checkout, run:

```sh
npm ci
npm ci --prefix mcp
npm run provision:local
npm run dev
```

Open the printed URL and go to `/admin` for first-run setup. To preload the demo
catalog, run `npm run db:seed` after provisioning and before starting the
development server. Use demo data and no-charge demo checkout while developing.
See [the codebase guide](docs/codebase.md) for architecture and implementation
details.

## Check your changes

```sh
npm run verify
```

Run the full local checks for code changes. For documentation changes, check the
rendered Markdown, links, and any commands you changed.

Useful narrower loops: `npm test` (unit), `npm run check` (diagnostics),
`npm run preview` (wrangler dev, production mode, needed to test middleware
and auth), `npm run test:storefront-equivalence` (proves a template refactor
didn't change rendered output).

## Open a pull request

Open your pull request against the public repository. Describe what changed,
link the related issue if there is one, and list the checks you ran. Include
before-and-after screenshots for visible changes.


- **One concern per PR.** A fix and a refactor are two PRs.
- **Keep the no-JS paths working.** The storefront works with JavaScript
  disabled; that's a feature, not an accident. Cart, search, and checkout all
  have plain-form fallbacks; don't break them.
- **New payment rails are adapters.** Implement `PaymentProvider`, wire the
  settings and webhook route, and leave checkout untouched. Same for storage:
  `StorageProvider`.
- **Match the customization ladder.** Runtime knobs go in Admin settings (D1),
  build-time knobs in `src/store.config.ts`, visual changes in theme tokens.
  Don't hardcode what belongs on the ladder.
- **Tests ride along.** A behavior change without a test that would have caught
  the old behavior is usually sent back.

## Before you build something big

Open an issue first and describe the change. This is a deliberately small
project: it stays within Cloudflare's free tier, ships near-zero client JS, and
avoids dependencies a merchant would have to operate. Proposals that add an
operational dependency (another service, another CLI, another daemon) need a
strong case. "No" often means "not in core". Forks and examples are welcome
and we're happy to link good ones.

## Reporting bugs

Open an issue with what you did, what you expected, and what happened instead.
If it involves payments, say which rail (Stripe, Lightning, OpenNode, demo) and
whether you were in test mode. Never include real keys, tokens, or customer
data in an issue.

Report security vulnerabilities privately using [SECURITY.md](SECURITY.md).
