# Task 9 public launch record

Prepared on 29 December 2026. This record distinguishes verified launch gates from steps that still require maintainer approval or a public repository.

## Name and repository

- The maintainer confirmed **StoreKit MCP** as the v0.1 launch name on 29 December 2026, after reviewing the potential confusion with Apple's StoreKit framework.
- The maintainer approved a fresh sanitized repository rather than waiting for GitHub Support to purge cached objects and pull-request references.
- The canonical launch repository is `https://github.com/invoicepulse/storekit-mcp-release`. It was created privately; making it public and publishing v0.1.0 are separate approval gates.
- The original repository remains private and untouched. Two superseded private candidates also remain unpublished at the maintainer's choice; review evidence is retained in the private integration repository.

## Historical personal-email remediation

Read-only checks of the original repository confirmed that the three old merge commits recorded in `task5-review.md` remained retrievable through GitHub's commit APIs and hidden PR metadata. The scan also found Gmail author metadata on the later PR #20 merge, `f90749300a59e43912e45b430bf5581da9f8ddae`. No email value is reproduced here.

For the fresh history, that PR #20 merge was replaced by `c9aa7e400c183cbf37a063a976a59f1bbf8f5813`, with the same tree, parents and message but an approved noreply identity. No product source or documentation content changed in that replacement. The resulting 70-commit base history contains zero commits with Gmail author or committer metadata; all Task 9 commits also use noreply identities.

GitHub's automatic test merge for the first integration-repository PR, `e8e4aa6581bb2f790cef06961156cec04f7787ed`, independently acquired Gmail author metadata. Fast-forward merging removed the advertised test-merge ref but not direct API access to the object. The release repository therefore has no PRs: review stays in the private integration repository and only reviewed noreply commits are fast-forwarded to release. See `docs/adr/0004-keep-the-release-repository-free-of-pr-objects.md`.

Only the sanitized `main` head is pushed to the canonical repository. No task branches, tags, releases, local `refs/t3/*` checkpoints or PR refs are pushed there. Authenticated GitHub API checks returned absent for all five exposed SHAs:

- `e94c0dd468e48bc53a66ccfe7cd12b14c52b2eea`
- `6db11493b380d4a174505c1376cf90446f237ef1`
- `edd0c41f739c7b72e32b973f0f0d8a3e357480c6`
- `f90749300a59e43912e45b430bf5581da9f8ddae`
- `e8e4aa6581bb2f790cef06961156cec04f7787ed`

Repeat the history and direct-object checks on the final heads immediately before publication, then repeat them anonymously before publishing the release.

## Production dependency triage

The pre-update `npm audit --omit=dev --json` runs reported 17 vulnerable root package entries and 14 in `mcp/`; these headline totals are not counts of confirmed exploitable paths. Static source and lockfile triage found:

- Public MCP request-body/batch and validation denial-of-service findings requiring patched Agents/MCP SDK/Zod versions and an explicitly enabled tool-input element limit.
- Two applicable `markdown-it` privileged-content parsing paths; smartquotes and inline-HTML paths are disabled in this store.
- Astro's critical image-processing advisory does not match the configured Cloudflare passthrough image service, but a compatible Astro update is warranted.
- Several remaining findings belong to development/build tooling, unused Node/Express adapters, OAuth client flows or other features this deployment does not enable. Build-only findings are not being forced away with unsupported major overrides.

The maintainer approved compatible updates and focused retesting. The release candidate uses Astro 7.5.4, markdown-it 15.0.3, Vitest 4.1.12, Agents 0.29.0, MCP SDK 1.32.1, MCP client/server 2.3.1 and Zod 4.6.6. Astro 7.5.4 raises the documented Node 22 minimum to 22.23.4; Task 8 used Node 22.24.0.

The final production audits report **0 MCP vulnerabilities** and **6 root vulnerabilities** (2 high, 4 moderate), reduced from 14 and 17 respectively. The remaining root entries are Astro's build-time SVGO/css-select/css-what/domutils chain; no attacker-controlled runtime SVG optimization path exists. Npm offers no compatible complete cleanup, so no forced downgrade or out-of-range override was applied.

The MCP server now limits structural tool input to 10,000 elements before Zod validation. Unit tests cover the accepted boundary, refusal above it and the base64 length for a 2.5 MiB decoded image. A separate built-Worker integration test uploads exactly 2.5 MiB through `upload_media` and reads back every byte; it passes through the Agents/MCP transport.

## Final verification and reviews

- `D1_TEST_PORT=8799 npm run verify` passed on the final dependency state: **93 unit-test files / 1,441 tests**, Astro diagnostics, design and demo checks, production build, D1 and MCP integration, checkout/order/refund/currency suites, Stripe-country checks and MCP deployment dry run.
- The focused maximum-base64 MCP integration scenario passed, including byte-exact readback. The three input-limit unit tests also passed independently.
- Claude Code 2.1.358 and Codex 0.180.0 each used `get_store_settings` against the updated built MCP Worker and returned `currency: usd`, `design: default`. These were local, authenticated smoke tests with synthetic data, not a repeat Cloudflare deployment.
- Independent standards/spec reviews found launch-state wording, Node-minimum, base64-coverage and evidence-attribution issues; all were corrected. The re-review found no other concrete defect beyond two contributor Node references, which were then corrected.
- The focused security review reported no qualifying new medium/high finding. Buyer/operator Durable Object separation, bearer enforcement and operator service-binding boundaries remain intact.

## Documentation, licence and privacy review

- minshop's MIT credit and licence remain present. HyperUI, Heroicons, Feather, both bundled OFL fonts and all demo-image sources have notices and source records.
- The release evidence now includes Task 8's final free-Cloudflare deployment, Claude Code 2.1.358 and Codex 0.180.0, all 30 demo images, a paid demo order and fulfillment. Real payment/email/provider and other untested paths remain disclosed.
- `PRIVACY.md` records self-hosting data responsibilities and prohibits real merchant/customer data in public contributions. It is not presented as an individual merchant's privacy policy.
- Clone commands target the canonical repository. Anonymous clone, policy and reporting-form checks remain pending while it is private.

## Remaining launch sequence

1. Push only the reviewed, sanitized commits to the release repository's `main`; recheck every advertised ref and exposed SHA.
2. Obtain explicit maintainer approval to make the canonical repository public and publish v0.1.0.
3. Make the repository public; enable private vulnerability reporting and verify the API and reporting/policy pages without submitting a test advisory.
4. Fast-forward the final public security wording and release notes, then verify the README's anonymous clone/setup links.
5. Repeat the full history, advertised-ref and exposed-SHA checks anonymously **before publishing the release**.
6. Publish the approved v0.1.0 release at the reviewed final main SHA, then verify the tag, release state and public links; recheck the exposed objects after publication as a final safeguard.
