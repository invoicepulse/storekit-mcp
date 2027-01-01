<img src="assets/icon.svg" width="64" height="64" alt="">

# StoreKit MCP

**An open-source online store that you deploy to your own Cloudflare account and operate by talking to an AI assistant.**

> **Status: v0.1.0.** Local demo checkout and a free Cloudflare deployment have been tested. Real payments, real email and several other production paths have not. Read [Tested / not tested](#tested--not-tested) before deploying.

## What it does

One deployment is one merchant's store, running on Astro, Cloudflare Workers, D1 and R2.

- **For shoppers:** a server-rendered storefront, cart, product search, categories, variants, shipping and checkout. A public JSON API and buyer MCP tools let an agent browse the same catalog and start a checkout without scraping HTML.
- **For the merchant:** a full Admin for products, orders, customers, pages, media, menus, shipping and settings. With a private MCP token, an assistant can manage products, categories, images, pages, menus, settings, shipping and order fulfillment through the same validation paths as Admin.
- **Fourteen designs:** Classic, Studio, Market, Corner, Runway, Lab, Stillwell, Dotparade, Pantry, Bloom, Terrain, Paperhouse, Gallery and Singular. [Preview the templates](website/README.md) and choose a design during setup. Switch in **Admin → Settings → Design** or with the `design` field in `update_store_settings`, without rebuilding or redeploying. See [CUSTOMIZING.md](CUSTOMIZING.md).
- **Worldwide currencies:** choose the store currency during setup, in Admin, or with `set_store_currency`; `get_store_settings` reads it. Formatting and charge amounts support zero-decimal currencies such as JPY and three-decimal currencies such as KWD. The currency locks once products, real orders or open checkouts exist; changing it does not convert the numbers in already-saved shipping rates.
- **Payments and delivery:** Stripe Checkout, self-hosted or hosted Lightning, a no-charge demo rail, shipping zones and rates, digital downloads, discounts, tax and order-email integrations. **Only demo checkout has been tested in this project; real payment and email providers have not.**
- **Optional extensions:** semantic search with Workers AI and Vectorize, image transformations, customer accounts and Cloudflare Access.

Payment processors, email services and optional Cloudflare features have their own limits and pricing. The basic Worker, D1 and R2 deployment can fit within free-plan allowances for a small store, but that is not a guarantee of zero cost.

## Screenshots

[![Stillwell storefront with the demo Merino Wool Beanie](docs/designs/stillwell/preview.webp)](docs/designs/01-stillwell.md)

[![Dotparade storefront with illustrated category links](docs/designs/dotparade/preview.webp)](docs/designs/02-dotparade.md)

| Pantry | Bloom | Terrain |
| --- | --- | --- |
| [![Pantry](docs/designs/pantry/preview.webp)](docs/designs/04-pantry.md) | [![Bloom](docs/designs/bloom/preview.webp)](docs/designs/05-bloom.md) | [![Terrain](docs/designs/terrain/preview.webp)](docs/designs/06-terrain.md) |

| Paperhouse | Gallery | Singular |
| --- | --- | --- |
| [![Paperhouse](docs/designs/paperhouse/preview.webp)](docs/designs/09-paperhouse.md) | [![Gallery](docs/designs/gallery/preview.webp)](docs/designs/10-gallery.md) | [![Singular](docs/designs/singular/preview.webp)](docs/designs/11-singular.md) |

The screenshots below use the demo catalog and the Classic design. Payment buttons depend on which methods the merchant enables.

<table>
  <tr>
    <td><a href="docs/media/storefront-desktop.png"><img src="docs/media/storefront-desktop.png" alt="Classic storefront showing the demo product catalog"></a></td>
    <td><a href="docs/media/cart-payment-rails.png"><img src="docs/media/cart-payment-rails.png" alt="Cart showing card, Lightning and demo checkout options"></a></td>
  </tr>
  <tr>
    <td align="center">Classic storefront with demo products</td>
    <td align="center">Cart with card, Lightning and no-charge demo checkout options</td>
  </tr>
  <tr>
    <td><a href="docs/media/lightning-invoice.png"><img src="docs/media/lightning-invoice.png" alt="Lightning invoice page with a QR code and wallet link"></a></td>
    <td><a href="docs/media/admin-dashboard.png"><img src="docs/media/admin-dashboard.png" alt="Admin dashboard with demo orders and sales totals"></a></td>
  </tr>
  <tr>
    <td align="center">Lightning invoice interface; real Lightning payment is untested</td>
    <td align="center">Admin dashboard with demo orders</td>
  </tr>
</table>

## Quick start: local

Requirements: **Node 22.23.4 or newer on the Node 22 release line**, npm and a shell.

```sh
git clone https://github.com/invoicepulse/storekit-mcp.git
cd storekit-mcp
npm ci
npm run provision:local
npm run dev
```

Open **http://localhost:4321/** for the store and **http://localhost:4321/admin** for Admin. The first visit opens the setup wizard: choose the store name, time zone, currency and design and create the admin password. Local development bypasses the login gate, but a public deployment does not.

`provision:local` builds the Worker, migrates the local D1 database and generates local `AUTH_SECRET`, `SECRETS_KEK` and `ADMIN_SETUP_TOKEN` values in the gitignored `.dev.vars`. To add demo products before starting the dev server, run `npm run db:seed`. The demo payment rail creates orders without charging anyone. Local `astro dev` bypasses the login gate; production-mode `npm run preview` asks for the `ADMIN_SETUP_TOKEN` from `.dev.vars` on first-run setup.

## Quick start: Cloudflare free plan

The shortest current path is the provisioning script below, not the untested Deploy to Cloudflare button. It creates real resources in your Cloudflare account.

> **New R2 accounts:** the tested account already had R2 enabled. First-time R2 sign-up was not tested. Cloudflare documents an R2 subscription even for free usage; whether a new account is asked for a payment card remains unconfirmed. Missing R2 buckets cause photo uploads to fail, and that failure currently produces a bare error page.

### 1. Deploy the storefront first

Use a unique lowercase slug; `my-store` is only an example.

```sh
git clone https://github.com/invoicepulse/storekit-mcp.git
cd storekit-mcp
npm ci
npx wrangler login
npm run provision:cf -- my-store
```

The script creates the D1 database and two R2 buckets, applies migrations, builds and deploys the storefront Worker, and sets random `AUTH_SECRET`, `SECRETS_KEK` and `ADMIN_SETUP_TOKEN` secrets. It prints the deployed address and saves the generated resource names and database id in `.instances/my-store.env`. The first-run setup credential is written separately to the gitignored, mode-600 `.instances/my-store.setup-token` file; the script prints its path, not its value.

**Keep the `<slug>-files` bucket private.** It holds paid digital deliverables. Never enable public `r2.dev` access or attach a public custom domain to that bucket. The separate `<slug>-images` bucket is for product and content images.

Immediately open **`https://<your-storefront-host>/admin/setup`**, paste the credential from **`.instances/my-store.setup-token`**, and finish the wizard. A fresh production setup refuses all writes without that credential unless verified Cloudflare Access is present. It is needed for first-run setup, not subsequent Admin logins. Keep the mode-600 file with the instance metadata for a future password reset; Worker secrets cannot be read back later. Teardown deletes this file. Payment, email and other provider keys are entered later in **Admin → Settings** and stored encrypted; they are not MCP configuration values.

### 2. Deploy the MCP Worker

The storefront must already be deployed: the MCP Worker links to it by service name. Keep both Workers in the **same Cloudflare account**.

From the repository root, with the same slug used above:

```sh
npm ci --prefix mcp

# Loads SLUG, DB_NAME and DB_ID written by provision:cf.
source .instances/my-store.env

# Use the deployed storefront's HTTPS origin, with no trailing slash.
STORE_URL='https://<your-storefront-host>'

sed -e "s/__NAME__/$SLUG/g" \
    -e "s/__DB_NAME__/$DB_NAME/g" \
    -e "s/__DB_ID__/$DB_ID/g" \
    -e "s#__STORE_URL__#$STORE_URL#g" \
    mcp/wrangler.template.jsonc > mcp/wrangler.jsonc

# Generate one long random token and save it for the assistant configuration.
openssl rand -hex 32

# Paste that same token at Wrangler's secure prompt.
npx wrangler secret put MCP_TOKEN --config mcp/wrangler.jsonc

npm run mcp:deploy
```

If `.instances/my-store.env` is unavailable, use the storefront Worker name, D1 name and database id printed during provisioning. Do not create a second database for MCP. The generated `mcp/wrangler.jsonc` is gitignored.

Wrangler prints the MCP Worker's address. Its MCP endpoint is **`https://<your-mcp-host>/mcp`**, not the Worker's root URL.

### Remove a Cloudflare instance

> **Irreversible:** this deletes the store, its database and its files.

Empty the `<slug>-images` and `<slug>-files` buckets, then run `npm run destroy:cf -- <slug>` and enter the slug to confirm. Teardown deletes both the storefront and MCP Workers, D1, both buckets, session KV and the local setup-token file. If a Worker, Vectorize, D1, KV or bucket deletion fails, it exits unsuccessfully and leaves residual-resource metadata and the setup credential in `.instances/` instead of claiming complete cleanup.

## Connect an AI assistant

Add a **streamable HTTP** MCP server at the `/mcp` endpoint. The generic configuration shape is:

```json
{
  "mcpServers": {
    "store": {
      "url": "https://<your-mcp-host>/mcp",
      "headers": {
        "Authorization": "Bearer <MCP_TOKEN>"
      }
    }
  }
}
```

Client configuration fields vary; use the client's remote/streamable HTTP connector rather than a stdio command. Omit the entire `headers` object for buyer-only access. Task 8 tested **Claude Code 2.1.358** and **Codex 0.180.0** against the remote endpoint.

For noninteractive **Codex `exec`**, pre-approve the two open-world image tools explicitly or Codex cancels their URL uploads before they reach the store:

```toml
mcp_servers.storekit.tools.add_product_image.approval_mode = "approve"
mcp_servers.storekit.tools.upload_media.approval_mode = "approve"
```

Use that override only for a private operator server you intend to manage, not a public buyer client.

| Tier | Authentication | Available tools |
| --- | --- | --- |
| **Buyer** | None | `browse_products`, `get_product_details`, `payment_methods`, `create_checkout`, `check_order_status` |
| **Operator** | `Authorization: Bearer <MCP_TOKEN>` | Buyer tools plus store-management tools |

Buyer checkout returns a checkout URL and order-status URL; Lightning can also return a payable invoice. A buyer client is public by design, so **never put the operator token in a public buyer client or share it with shoppers**.

Current operator areas:

| Area | Read | Change | Remove |
| --- | --- | --- | --- |
| Products | `list_products`, `get_product` | `create_product`, `update_product` (can hide a product) | `delete_product` |
| Images | `list_media` | `upload_media`, `add_product_image`, `update_product_image` | `remove_product_image`, `delete_media` |
| Categories | `list_categories` | `create_category`, `update_category` | `delete_category` |
| Pages | `list_pages`, `get_page` | `create_page`, `update_page` | `delete_page` |
| Menus | `get_menus` | `add_menu_item`, `update_menu_item` | `remove_menu_item` |
| Settings, design and currency | `get_store_settings` | `update_store_settings` (including `design`), `set_store_currency` | |
| Shipping | `get_shipping` | `update_shipping`, `create_shipping_zone`, `update_shipping_zone`, `save_shipping_rate` | `delete_shipping_zone`, `delete_shipping_rate` |
| Orders | `list_orders`, `get_order`, `order_stats`, `daily_totals` | `fulfill_order` | |

Operator changes execute inside the storefront Worker through a service binding, using Admin's validation and cache-clearing paths. Deletes affect one named item at a time and are marked destructive.

**The MCP token is as powerful as an admin session for these operations.** It can change prices, delete products and expose customer addresses. Store it like the admin password. Rotate it with the same `wrangler secret put MCP_TOKEN --config mcp/wrangler.jsonc` command. If `MCP_TOKEN` is unset, operator tools are unavailable while buyer tools remain public.

Payment, email and other secret keys stay in Admin: MCP may report whether a key is set, never its value. Initial admin setup/password management, refunds, shipping labels, product variants and digital-download management also remain in Admin.

Two input details matter:

- **Operator tools reject unknown fields. The five buyer/shopping tools currently ignore fields they do not know**, such as `qty` instead of `quantity`; always inspect the returned checkout or error instead of assuming an unknown field was applied.
- Image tools accepting a URL allow public HTTPS images only, block private/internal addresses, and enforce format and size limits. Remote images are limited to 5 MB; base64 image input is limited to 2.5 MB. Both paths worked on Cloudflare, but one maximum-size base64 upload measured 60 ms CPU and no safe sustained rate has been established.


## Optional assistant skills

Both skills come with the repository. Open the repository root as your workspace in Codex, Antigravity, or Claude Code and start a new session. In Codex, type `$storekit-setup` or `$storekit-manage`. In Antigravity or Claude Code, use `/storekit-setup` or `/storekit-manage`.

- **storekit-setup** walks through deploying to your own Cloudflare account, connecting your assistant, and placing a no-charge demo order.
- **storekit-manage** guides product, design, and order changes through your connected MCP server and checks the result.

Codex and Antigravity discover the skills in `.agents/skills/`. Claude Code uses the relative links in `.claude/skills/`. If your ZIP extractor or Git checkout leaves those links as plain files, replace each with a copy of the matching folder from `.agents/skills/` in your local checkout. The skills are optional guidance and use the same MCP connection described above.

## Tested / not tested

### Existing evidence

- **Local automated checks:** `npm run verify` covers unit and integration tests, Astro diagnostics, design checks, a production build and MCP checks. The integration suite exercises store management through MCP and storefront results. USD, JPY and KWD price/checkout behavior is covered by tests.
- **Local manual checks:** the store, Admin and demo checkout have been run with demo products. Fetching an image from a public URL through MCP was checked separately; the automated MCP tests do not download from the web.
- **Free Cloudflare, 28 December 2026:** `provision:cf`, storefront setup, search, cart, demo checkout, Admin, and both tiers of the **earlier Task 4 MCP server** worked. Deployed JPY and KWD prices agreed across the storefront, API, demo order and MCP. The deployment used demo data, a `workers.dev` address and page caching off by default.
- **Fresh README rehearsal, 29 December 2026:** a new storefront and the current MCP Worker deployed to the same free account. Remote protocol checks passed for buyer/operator isolation, design, currency and shipping rules, the product currency lock, public-URL upload and three 2.5 MiB base64 uploads. An MCP design switch changed an already-cached shopper page immediately. See [the rehearsal record](docs/research/task5-release-rehearsal.md).
- **Final Task 8 rehearsal, 29 December 2026:** the credential-enabled store deployed from the README on free Cloudflare. Claude Code and Codex completed authenticated management and buyer flows; all 30 demo images, design/currency changes, public-URL upload, a paid demo order and fulfillment were independently verified. First-run credential refusal and absence-aware teardown also passed. See [the Task 8 evidence](docs/research/task8-fresh-deployment.md).
- **Design switching:** the original six designs were checked in the built store without a rebuild. The eight newer designs have built-Worker tests for switching, variants and demo orders. Cloudflare tests with page caching enabled confirmed that both Admin and MCP design switches cleared cached pages immediately.
- **Free-plan limits:** the sample deployment completed load checks without a Worker CPU-limit shutdown, but many page types occasionally exceeded 10 ms CPU and Admin settings/login exceeded it more often. One maximum-size base64 upload measured **60 ms CPU**; other large-upload events were not delivered by the tail. Do not assume repeated maximum-size uploads fit the free plan.

Full evidence and CPU measurements: [docs/research/free-plan-deploy.md](docs/research/free-plan-deploy.md).

### Not tested yet

- Real Stripe, Lightning or OpenNode payments; real email delivery; a custom domain; and the Deploy to Cloudflare button.
- First-time R2 activation on a new Cloudflare account, including whether it requests a payment card.
- Production hardening or a safe sustained rate for traffic and maximum-size base64 uploads beyond the small, recorded free-plan checks.

The [v0.1.0 release notes](docs/releases/v0.1.0.md) record the verified features, evidence and known limits.

## Contributing

Bug reports, documentation fixes, storefront design improvements, and MCP
contributions are welcome. Read the [contribution guide](CONTRIBUTING.md)
to set up a local store and open a pull request. For security issues, use the
private reporting instructions in [SECURITY.md](SECURITY.md).

## Development and detailed documentation

Run the full local checks from a clean checkout with Node 22:

```sh
npm ci
npm ci --prefix mcp
npm run verify
```

The D1 integration check normally needs port 8791 free; set `D1_TEST_PORT` to another port if necessary. Documentation-only changes do not exercise the store.

- [docs/codebase.md](docs/codebase.md) — architecture, commands, invariants, test recipes and known traps.
- [CUSTOMIZING.md](CUSTOMIZING.md) — design contract, tokens and how to add a storefront design.
- [docs/research/free-plan-deploy.md](docs/research/free-plan-deploy.md) — what the real free-plan deployment measured and what failed.
- [docs/adr/](docs/adr/) — decisions covering runtime designs, currency and operator tools inside the storefront Worker.
- [docs/brief.md](docs/brief.md) — product goal, v0.1 scope and later work.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — reused-code sources and licence notices.
- [SECURITY.md](SECURITY.md) — security policy and reporting.
- [PRIVACY.md](PRIVACY.md) — self-hosting data responsibilities and contribution privacy.

## Credits

**Built on [minshop](https://github.com/ddyy/minshop) by Daniel Yang (MIT).** The storefront, Admin and original MCP server are built from minshop's code, imported at the commit recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). StoreKit MCP adds runtime-switchable designs, runtime currency selection and broader store-management tools. Please retain minshop's licence and credit when reusing this project.

- [minshop's documentation](https://github.com/ddyy/minshop#readme) — inherited provider setup and implementation background. Provider-specific instructions there are not evidence that StoreKit MCP has retested those integrations.
