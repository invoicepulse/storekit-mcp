# Task 8 fresh deployment and AI client rehearsal

Done on 29 December 2026 on the maintainer's existing free Cloudflare account. The final store and MCP Worker were new, used the same D1 database, and contained only demo and synthetic test data. This record deliberately omits deployment addresses, credentials, session identifiers and order tokens.

A preliminary deployment from an older local checkout was destroyed before any client tests and is not counted as evidence. The full client flow was then rehearsed against merged Tasks 5–7 and repeated against the final credential-enabled patch (`be8f564`). Results below are from that final repeat unless noted otherwise.

## README deployment and bootstrap

- Node 22.24.0 and Wrangler 4.177.0 followed the README provisioning path. D1, both R2 buckets, the storefront and MCP Workers deployed without a payment-card request. R2 was already active on this account, so first-time activation remains untested.
- Provisioning created `ADMIN_SETUP_TOKEN` as a Worker secret and a mode-600 local credential file. The token did not appear in the provisioning log.
- Anonymous setup POSTs with a missing token and with a wrong token both returned the form error and left the store empty and unchanged. A valid token completed empty setup, issued an authenticated Admin session, and anonymous Admin redirected to login.
- The built-Worker integration suite also proves that a missing server-side secret fails closed before writes, bad credentials change nothing, a valid credential succeeds, and an existing Admin session does not need the bootstrap token.
- The middleware preserves its gate-time bootstrap decision in `locals`; a password written by another request cannot make an admitted unauthenticated request skip token validation.

## Real AI clients

Two installed, authenticated clients connected to the remote streamable-HTTP `/mcp` endpoint and selected the tools themselves. Local built-in tools were disabled or the local sandbox was read-only. No direct API call substituted for an AI-driven mutation.

| Client | Operator work verified | Buyer work verified |
| --- | --- | --- |
| **Claude Code 2.1.358** | Read settings; switched to Lab and set the announcement; changed USD → JPY → KWD → USD and checked same-currency/invalid-currency behavior and shipping-number scaling; read and fulfilled the paid order | Found the test product and created the quantity-two demo checkout |
| **Codex 0.180.0** | Confirmed the product currency lock; created and updated a category, product, page, menu entries and shipping zone; hid/restored the product; attached a public-HTTPS product image and read it back | Read the paid order status and line items |

Codex initially cancelled both URL-image calls because they advertise `openWorldHint` and interactive approval is unavailable in `exec`. The successful final run used per-tool `approval_mode = "approve"` only for `add_product_image` and `upload_media`; the README now records this client requirement. Other approval behavior was unchanged.

## Independent acceptance results

- **Access tiers:** anonymous listing contained exactly the five shopping tools; the operator listing contained 44 tools. A wrong token returned 401, cross-tier session access returned 404, and a buyer session could not call an operator tool.
- **Design and currency:** the storefront served Lab's stylesheet and announcement after the AI change. Tool readbacks showed the test shipping amount/threshold changing from 500/5000 USD minor units to 5/50 JPY, 5000/50000 KWD, then back to 500/5000 USD. Independent final reads confirmed USD and Lab.
- **Demo catalog:** all 30 products had realistic descriptions and product pages. Every demo image returned HTTP 200 as WebP with the exact manifest byte count: 2,918,502 bytes in total.
- **Authenticated management:** the final product had price 1850 USD minor units, stock 12, weight 350 g and active status. Its category, published Markdown page, menu links and Portugal shipping rate (450) appeared correctly. Script-like Markdown was escaped in the rendered body.
- **Images:** Codex's public-HTTPS upload returned a stored JPEG and the requested alt text, and the product page served it. Loopback and link-local image sources were refused.
- **Demo order:** Claude's checkout returned subtotal 3700, shipping 450 and total 4150 USD minor units. Demo approval plus one replay produced exactly one paid order and moved stock 12 → 10. Codex read paid status anonymously. Claude fulfilled the order; independent readback confirmed `fulfilled`, carrier CTT and the synthetic tracking number.

## Automated checks and reviews

- `D1_TEST_PORT=8798 npm run verify` passed on the final patch: **92 unit-test files / 1,438 tests**, Astro diagnostics, design checks, demo D1/R2 checks, production build, checkout/order/reservation/refund/currency suites, clean-room D1, MCP integration, Stripe-country checks and MCP deployment dry run.
- Focused bootstrap and demo setup tests passed after the production build. Shell syntax and `git diff --check` passed.
- Independent code and security reviews found and led to fixes for the bootstrap password-state race, recovery-token documentation, missing `.dev.vars.example` secret, MCP/resource teardown omissions, secondary-prompt cancellation and absent-resource retry behavior. The final teardown review reported **no blocking findings**.

## Remaining gaps / not covered

- No Stripe test-mode credentials were available. Real Stripe test payments, partial provider refund followed by Admin's remaining refund, and genuine Stripe webhook delivery/redelivery remain untested. No real card or other live payment provider was used.
- Task 7's shared-cart/direct-variant regression cases passed in the local built-Worker suite. The optional additional remote variant rehearsal was not run; the deployed AI order used a non-variant product.
- Real email, Lightning, OpenNode, a custom domain and the Deploy to Cloudflare button were not tested.
- First-time R2 activation and whether a brand-new account requests a payment card remain unconfirmed.
- No new sustained-traffic or maximum-size base64 CPU study was performed; the earlier Task 5 measurements still apply.

## Cleanup

The final image objects were deleted, then the absence-aware teardown removed both Workers, D1, both buckets and session KV. A second teardown with every target already absent also succeeded, proving the retry path. The local setup-token file and generated MCP configuration were removed with instance metadata. Temporary credentials, transcripts and test scripts were deleted after the evidence was committed.
