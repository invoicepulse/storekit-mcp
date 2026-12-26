# Product brief

Written 26 December 2026, before any code existed. It records the goal, the options discussed and a recommended v0.1. It is input to planning, not an instruction to start building. Where an ADR in `docs/adr/` or the published spec disagrees with this brief, the ADR or spec wins.

## Decided since (27 December 2026)

- v0.1 is planned around a demo store. Product sizes and colours are left out.
- Checkout is WhatsApp only: no online payment and no saved orders. Saved orders come in the next version.
- The name "StoreKit" is dropped, because it is Apple's in-app purchase framework. The new name is open.

## 1. Read this first

Build a genuinely usable, open-source toolkit that lets different people launch and manage their own small e-commerce storefronts using an MCP-compatible AI assistant. Storefronts should deploy into each user's own Cloudflare account and be usable within the relevant free-tier allowances at small scale.

The user wants to start quickly and spend only a few hours on an initial MVP. They intend to use both Codex and Claude Code through T3 Code. Do not make the product depend on T3 Code: that is the development environment, not a required component of the resulting toolkit.

All communication and documentation should be in English.

### What is established versus proposed

| Item | Status |
| --- | --- |
| Open-source, reusable MCP toolkit for e-commerce stores | User's core goal |
| Cloudflare deployment with a free entry point | User's core goal |
| Different people deploy and use their own stores | User's core goal |
| Reuse premade templates to avoid designing from scratch | User's preference |
| Few-hour initial build rather than a large platform | User's constraint |
| Product name | Not confirmed |
| React/Vite + Worker + D1 | Recommended implementation default |
| Local stdio MCP server calling a protected Worker API | Recommended MVP shortcut |
| WhatsApp checkout rather than payment processing | Recommended MVP scope, not an explicit user requirement |
| One store per deployment, one template in v0.1 | Recommended scope control |

Use the recommended defaults unless an existing repository or new user instruction provides a good reason to change them. Record material deviations. Do not repeatedly ask the user about routine implementation details.

## 2. Product name and positioning

Use a neutral working title until the user confirms a name. The last suggested preference was **StoreForge MCP**, with `storeforge-mcp` as a possible repository name. This was an assistant recommendation, not a confirmed choice, and name/package/domain availability has not been checked.

Other suggestions were StoreKit MCP, OpenCartographer, StorePilot MCP, and EdgeStore MCP. These also remain unverified naming ideas.

Suggested positioning:

> An open-source MCP toolkit for launching and managing customizable, self-hosted storefronts on Cloudflare.

Suggested tagline:

> Launch and manage your own storefront through AI.

Describe the early release accurately as a storefront with cart and WhatsApp order handoff. Do not imply it already includes online payments, payment reconciliation, order fulfillment, or a full commerce backend.

## 3. Intended users and core experience

Initial audience: developers, makers, and small merchants who can follow a short setup guide, have a Cloudflare account, and want control of their store without a mandatory paid commerce platform.

The merchant journey should be:

1. Clone or use the repository template.
2. Install dependencies, create a D1 database, apply migrations, and configure a management secret.
3. Build and deploy the storefront and API to their own Cloudflare account.
4. Configure the local MCP server in a compatible client with their store URL and management secret.
5. Ask the assistant to change the store name, add products, change prices, or publish/unpublish products.
6. Open the storefront and see the saved changes after a refresh; product edits must not require rebuilding the frontend.
7. Share the storefront URL. Customers browse products, use a cart, and hand the order to the merchant through WhatsApp.

The main demo should be: **an MCP tool adds or updates a product, the change is persisted, and the deployed storefront displays it.**

## 4. MVP boundaries

### Include in v0.1

- One responsive storefront template, adapted from appropriately licensed existing code.
- Store settings: name, short description, logo URL, brand color, one currency, WhatsApp number.
- Products: stable ID, slug, name, description, image URL, integer price in currency minor units, availability, and published flag.
- Product grid, a product detail view, and useful empty/error/loading states.
- Browser-local cart with quantity controls and correct totals.
- WhatsApp checkout with a clear itemized message; the customer reviews and sends it in WhatsApp.
- D1-backed persistence for store settings and products.
- A public read API that exposes only published products and public store settings.
- An authenticated management API for the MCP process.
- Five core MCP tools, described below.
- Local development, migrations, sample data, build, deployment, and MCP connection documentation.
- A public-repository-ready license, upstream attribution, contribution guidance, Code of Conduct, and security reporting guidance.

### Defer beyond v0.1

- Arbitrary WooCommerce/Shopify theme importing or automatic theme conversion.
- Many templates, visual page builders, or free-form AI generation of executable website code.
- Customer accounts, admin dashboards, staff roles, or multi-tenant shared hosting.
- Stripe or other payment gateways, taxes, shipping rates, courier integrations, refunds, invoices, or recurring billing.
- An order database, guaranteed order placement, inventory reservations, or stock decrements.
- Automatic Cloudflare account provisioning, collecting users' Cloudflare credentials, or production OAuth infrastructure.
- Hosted remote MCP, an npm package release, R2 image uploads, analytics, and additional database adapters.

Keep product availability simple. WhatsApp handoff is an inquiry/order request; it does not reserve stock or prove payment/order acceptance. Display that accurately.

## 5. Recommended architecture

Use a small TypeScript workspace if starting from an empty repository:

| Component | Recommendation | Responsibility |
| --- | --- | --- |
| Frontend | React + Vite, existing Tailwind template | Storefront, cart, order message |
| API | Cloudflare Worker, optionally a small router such as Hono | Public reads, protected management routes |
| Database | Cloudflare D1 | Store settings and products |
| MCP | Local Node.js stdio process using the official MCP TypeScript SDK | Validated tools calling the protected API |
| Hosting | Worker static assets plus API, same origin | One deployable store surface |
| Development | Wrangler local mode and local D1 | Run without production credentials |
| Images | User-supplied HTTPS image URLs and bundled safe placeholders | Avoid upload infrastructure initially |

Verify current SDK, runtime, Wrangler, and static asset routing documentation before implementing. Pin compatible dependency versions and commit a lockfile. Do not copy obsolete MCP imports from memory.

The MCP server is local in this proposed MVP; the storefront and its data API are hosted on Cloudflare. This still provides a real MCP integration. Document the distinction clearly. A remote MCP endpoint is a future option if users need browser-only clients; do not silently promise compatibility with clients that cannot run local stdio servers.

Use one independent store per deployment. Different users get separate databases, secrets, and Cloudflare accounts. Avoid a central service that pays for everyone else's stores.

Serve public `/api/*` routes as API routes and frontend routes as static assets. Ensure SPA fallbacks cannot accidentally turn API failures into HTML success responses.

### Suggested repository layout

| Path | Purpose |
| --- | --- |
| `apps/storefront/` | Adapted React/Vite frontend |
| `apps/worker/` | Worker routes, bindings, migrations and deployment config |
| `packages/mcp/` | Local stdio MCP process |
| `packages/shared/` | Small shared schemas/types, if useful |
| `docs/` | Setup, deployment, client configuration, architecture and limitations |
| `README.md` | Product explanation and fastest working path |
| `THIRD_PARTY_NOTICES.md` | Original template source and required notices |

This is a suggested layout, not a requirement to build abstraction layers. Prefer fewer files and one package manager. If existing code uses a simpler structure, preserve it.

## 6. Template reuse

Do not design the whole storefront from scratch. Choose one compatible, permissively licensed frontend, inspect its actual license and dependencies, and retain useful components.

Candidates discussed:

| Candidate | URL | Why it was considered |
| --- | --- | --- |
| Ecommerce React | https://github.com/danilo62x/ecommerce-react | React/Vite storefront with mock data, cart and several views; repo describes MIT licensing |
| Tailwind Ecommerce | https://github.com/bbulakh/tailwind-ecommerce | HTML/Tailwind layouts; repo describes MIT licensing |
| QuickCart | https://github.com/GreatStackDev/QuickCart | Next.js/Tailwind frontend; repo describes MIT licensing; may require extra adaptation for this architecture |

These are candidates, not a final selection or a full audit. Check the current repository and actual LICENSE file. Prefer a minimal standalone frontend over a backend-heavy starter that requires additional paid services. A short evaluation should decide the template; do not spend the session building a comparison framework.

Preserve the original license and copyright notices for reused code. Credit the upstream repository and preferably record the imported commit. Check images, fonts, icons, and demo assets separately; replace assets whose reuse terms are unclear. Do not put paid templates in a public repository merely because they can be downloaded.

WooCommerce themes are not drop-in React/Vite templates: they depend on WordPress/PHP or WordPress/WooCommerce blocks. Shopify themes similarly target their own platform. A general theme importer is outside this MVP. It is fine to adapt allowed frontend code manually; describe that as adaptation, not full platform compatibility.

The project's original contribution should be clear: the MCP tools, secure management connection, shared data model, Cloudflare deployment flow, and working end-to-end integration. Do not present upstream template code as original work.

## 7. Data model and invariants

Implement a singleton store settings record and a products table. A practical starting model:

| Record | Fields |
| --- | --- |
| Store | `id`, `name`, `description`, `logo_url`, `brand_color`, `currency`, `whatsapp_number`, timestamps |
| Product | `id`, unique `slug`, `name`, `description`, `image_url`, `price_minor`, `available`, `published`, timestamps |

- Use stable IDs independent of display names.
- Use parameterized D1 queries and database constraints for uniqueness and valid values.
- Keep descriptions plain text in v0.1; do not render untrusted HTML.
- Use integer minor-unit prices, never floating-point currency arithmetic. If time is tight, explicitly support a small documented set of two-decimal currencies first. Do not imply every currency has two decimal places.
- Validate prices as nonnegative safe integers and quantities as positive bounded integers.
- Default new products to unpublished. Publishing must be an explicit field update.
- Normalize and validate WhatsApp numbers to international digits suitable for `wa.me`.
- Use schema validation for lengths, allowed fields, URL schemes, slug format and brand color.
- Currency changes require care: changing a code must not silently reinterpret existing prices. For v0.1, reject currency changes after products exist, unless implementing an explicit conversion workflow.
- Seed only sample products and a clearly marked example store. Never seed private customer data or real credentials.

## 8. MCP contract

Expose structured input schemas, concise descriptions, and structured outputs. Management API logic should be shared conceptually with tools, not reimplemented with separate business rules.

| Tool | Inputs | Expected behavior |
| --- | --- | --- |
| `set_store_settings` | Validated partial store settings | Update settings; return saved public fields and URL |
| `upsert_product` | Optional existing ID; product fields | Create when no ID is supplied, update when a known ID is supplied; unknown IDs return not found |
| `list_products` | Optional filters and bounded pagination | Return products including drafts to the authenticated merchant |
| `delete_product` | Product ID and explicit destructive intent | Delete only the specified product; report not found accurately |
| `get_store_url` | None | Return configured, validated public storefront URL |

For deletion, use the SDK's destructive annotation where supported and explain the consequence. Do not implement bulk deletion in v0.1. The assistant/client should get user intent before deletion; do not rely on an LLM's behavior as the API's access control.

Use the SDK for protocol handling and tool discovery; do not invent a custom JSON protocol and call it MCP. Verify initialization, tool listing and invocation with an actual client or MCP Inspector.

All stdio protocol output goes to stdout through the SDK. Send logs to stderr and never print secrets. Use bounded network timeouts and actionable errors. Do not automatically retry a create request after an uncertain response unless you implement idempotency.

Return errors that distinguish invalid input, unauthorized access, missing records, timeouts, and unavailable storage. Do not report success for a failed write.

## 9. API and security baseline

Suggested routes, subject to simple implementation adjustments:

| Access | Route | Role |
| --- | --- | --- |
| Public | `GET /api/store` | Public store settings |
| Public | `GET /api/products` | Published product list |
| Public | `GET /api/products/:slug` | One published product |
| Protected | `PATCH /api/manage/store` | Change store settings |
| Protected | `GET /api/manage/products` | Merchant list including drafts |
| Protected | `POST /api/manage/products` | Create product |
| Protected | `PATCH /api/manage/products/:id` | Update product |
| Protected | `DELETE /api/manage/products/:id` | Delete product |

For this single-owner MVP, a strong bearer secret stored as a Worker secret and in the local MCP environment is acceptable. It is a limited first-release approach, not a multi-user authentication design.

- Fail closed when the management secret is missing. Never ship a default public admin key.
- Never embed the management secret in browser code or a `VITE_*` variable.
- Allow public reads without exposing drafts, private fields, or secrets.
- Keep browser storefront reads same-origin. Do not allow wildcard cross-origin management access.
- Validate bodies, bound request sizes, and reject unexpected fields.
- Keep secret values out of Git, screenshots, tool results, README examples, and logs.
- Provide `.env.example`/`.dev.vars.example` with placeholders only, plus appropriate ignore rules.
- The merchant sets Cloudflare credentials through official local tooling. The app should not collect them.
- The MCP server should call only its explicitly configured store origin. Do not expose an arbitrary URL-fetch tool.
- Product image URLs are displayed in the browser; do not fetch arbitrary images server-side in v0.1. Document that external images may disclose visitor requests to the image host.
- Order messages are URL-encoded. Keep customer information out of URLs unless the customer knowingly supplies it for the WhatsApp handoff; the MVP can omit customer personal details entirely.

## 10. Cart and checkout behavior

Keep the cart in local browser storage. It should survive refreshes without containing management credentials or sensitive customer data.

Before handing off an order, refresh or verify the public product data. Handle products that were deleted, unpublished, made unavailable, or repriced after being added to the cart. Show the current total and let the customer review it.

Generate an encoded WhatsApp message with store name, product names, quantities, unit prices, line totals, currency, total, and storefront URL. Open WhatsApp only when the customer activates checkout; the customer must send the message themselves. Disable checkout if the merchant has not configured a valid number. Handle an oversized cart/message sensibly.

Do not show a fake order confirmation or order ID. No order record exists on the server in this version. State that availability, delivery and payment will be confirmed by the merchant.

## 11. Build sequence and time budget

The few-hour target is a scope constraint, not a guarantee. Verify dependency compatibility early and prioritize the vertical slice over extra screens.

| Phase | Approximate budget | Outcome |
| --- | --- | --- |
| Inspect and select | 20–30 min | Existing repo checked; template and license selected; minimal plan recorded |
| Storefront | 45–60 min | Working template, product rendering, cart and configurable branding |
| Persistence/API | 45–60 min | Migrations, public reads and authenticated management writes |
| MCP integration | 45–60 min | Five tools and tested client connection |
| Release preparation | 45–60 min | Build, meaningful checks, deployment guide and demo assets |

If time runs short, cut extra template pages, fancy animations, filters, and decorative polish first. Keep authentication, persistence, MCP correctness, deployment reproducibility and truthful checkout behavior.

Do not add a second database. If the project later chooses Postgres, treat that as a deliberate architecture change.

## 12. Testing and definition of done

Run a small set of meaningful automated checks and an end-to-end smoke test. Do not create a large suite that only mirrors implementation details.

- Type checking and production build pass.
- Migrations work against a clean local D1 database.
- No/incorrect management token rejects every management route, with no mutation.
- Draft products never appear through public list/detail endpoints.
- Valid MCP create/update operations persist and are visible through the public API after publishing.
- Invalid prices, quantities, slugs, URLs and unknown IDs produce useful errors.
- Duplicate slugs are handled without corrupting data.
- Cart calculations, quantity changes and product price/availability changes behave correctly.
- WhatsApp message encoding and disabled checkout states work.
- At least one narrow and one desktop viewport are checked; keyboard controls and focus work.
- Secrets are absent from browser assets and committed files.
- Actual MCP initialization, tool discovery and one write/read cycle succeed.

A reviewable v0.1 is complete when another developer can follow the README, deploy their own copy, connect an MCP client, change products and settings, and use the storefront cart/WhatsApp flow without hidden manual code edits.

If deployment credentials are unavailable, finish and test the local implementation, provide exact deployment instructions, and mark live deployment as unverified. Never invent a live URL, successful test, screenshot, or GitHub release.

## 13. Deployment, onboarding and free-tier claims

Document the actual commands produced by the implementation, including installation, local run, local/remote migrations, sample data, build, management-secret setup, deploy and MCP launch. Test commands instead of pasting assumed CLI syntax.

Avoid brittle absolute paths in distributed MCP examples. Show the selected clients' current configuration format with placeholders and explain where the local process runs. Cover a generic stdio MCP client; verify any T3 Code/Codex/Claude Code-specific instructions against their current documentation.

Use environment names such as `STORE_API_URL` and `STORE_ADMIN_TOKEN` for the local MCP process and `ADMIN_TOKEN` for the Worker secret. Include only public configuration in the frontend. Use an explicit production store URL; a future custom domain is optional.

Say **“deployable within Cloudflare's free-tier limits for small stores.”** Do not say unlimited hosting or permanently free infrastructure. Domain registration, AI client subscriptions/model usage, payment processors and usage beyond free allowances are separate costs. The storefront should continue to run without a continuously running AI agent or mandatory LLM API account.

Verify current Cloudflare limits before writing numerical pricing claims. Document the deployment footprint and known limits briefly.

## 14. Required delivery package

The implementing agent should leave:

1. Working source and lockfile.
2. D1 migrations and safe sample data.
3. Storefront, Worker API and MCP process.
4. README with the fastest complete setup path.
5. Architecture/limitations and deployment/client-setup docs.
6. MIT or Apache-2.0 license for original code, with upstream licenses/notices preserved. MIT is a reasonable default if compatible with selected code.
7. `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, and a short roadmap.
8. Appropriate CI for type checking, build and critical tests.
9. Actual demo screenshots and a short demo script; do not manufacture usage metrics.
10. A concise completion report: implemented behavior, checks run, local/live status, known limitations, and remaining tasks.

A `v0.1.0` release is appropriate when working. Preparing release notes is in scope; publishing externally needs the maintainer's go-ahead.

## 15. Later roadmap

After one working release and user feedback, consider multiple templates with a shared product/settings contract; R2 uploads; authenticated remote MCP; an owner dashboard; an order database and real checkout; courier/payment adapters; and more automated onboarding. Each adds real complexity and should be selected by user need.

## 16. Technical references

- Cloudflare MCP overview: https://developers.cloudflare.com/agents/model-context-protocol/
- Cloudflare Workers docs: https://developers.cloudflare.com/workers/
- Cloudflare D1 docs: https://developers.cloudflare.com/d1/
- WooCommerce theme background: https://developer.woocommerce.com/docs/getting-started/scaffolding
