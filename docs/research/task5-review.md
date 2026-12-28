# Task 5 review record

Reviewed on 29 December 2026, against `origin/main` at `39b5291bb6f8a9eee8a0449ab3083fa70de3b7ad` and the Task 5 implementation.

## Verification

- `npm run verify` completed with exit code 0: unit tests, Astro diagnostics, design checks, production build, D1 and MCP integration, Stripe country checks and MCP typecheck/deployment dry run.
- The focused settings integration and Astro checks passed again after the review fixes.
- The fresh Cloudflare rehearsal and its results are in `docs/research/task5-release-rehearsal.md`.

## Code review against the brief

Two independent reviewers covered repository standards and the spec.

- Spec: no missing, partial, out-of-scope or apparently incorrect implementation found.
- Standards: two launch-sequence documentation issues and one duplicated shipping-warning predicate were found. All three were corrected; `shippingRatesNeedReview()` is now shared by Admin and MCP.

## Security review

The focused review found no high-confidence vulnerability introduced by Task 5. Separate whole-repo reviews covered MCP authentication and sessions, service bindings, image fetching, secret storage, Admin access, checkout, orders, payments, webhooks and downloads.

Two pre-existing findings survived independent adversarial verification. Their reproduction details and recommended fixes were reported directly to the maintainer rather than committed as public-bound exploit instructions:

- Checkout must require a valid selected variant wherever active variants exist, including shared cart resolution. This belongs to Task 7; a direct buy-now guard alone is not enough.
- First-run Admin setup needs a merchant-only bootstrap credential or verified Cloudflare Access before public launch. Changing Admin access needs the maintainer's approval and belongs to the Task 8–9 launch gates.

Neither finding is in Task 5's changed code. The focused Task 5 security review passed; the pre-existing findings remain launch blockers until their owning tasks resolve them.

On 29 December 2026, `npm audit --omit=dev` also reported 17 advisories in the root tree (two critical-rated) and 14 in MCP (two critical-rated). These are un-triaged dependency advisories, not confirmed exploitable paths in this store; some cover build tooling, unused adapters, OAuth behavior this server does not use, or denial of service outside the focused review. Packages and lockfiles were not changed without permission. Task 9 should assess reachable advisories and apply compatible updates with maintainer approval before launch.

## Git history and privacy

- Text review covered 159 commits and 1,106 unique reachable blobs across all refs at the time: no usable secrets or real customer/merchant records found.
- Visual review covered 56 unique historical image blobs, every GIF frame and rendered SVG/ICO files: no actionable private data found. No document-like binary payloads were found in a follow-up signature sweep.
- Current `main` uses replacement merge commits without the maintainer's personal email. The three old merge SHAs were absent from remote pull-request refs, but GitHub's API still returned all three on 29 December 2026:
  - `e94c0dd468e48bc53a66ccfe7cd12b14c52b2eea`
  - `6db11493b380d4a174505c1376cf90446f237ef1`
  - `edd0c41f739c7b72e32b973f0f0d8a3e357480c6`
- Task 9 must have GitHub purge those objects or use a maintainer-approved fresh sanitized repository. Local `refs/t3/*` checkpoints must never be pushed.

## Cleanup

With the maintainer's approval, the Task 5 MCP Worker, storefront Worker, D1 database, both R2 buckets and session KV namespace were deleted after the rehearsal. Follow-up checks confirmed they were absent; the optional Vectorize index had never existed. Task 4 and unrelated account resources were not touched.
