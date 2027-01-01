# Product brief

Updated 1 January 2027. This replaces the first brief, which planned a small WhatsApp store from scratch; that version is in Git history.

## Goal

An open-source online store that anyone can deploy to their own Cloudflare account and run by talking to an AI assistant. It should fit within Cloudflare's free allowances for a small store.

## Decisions

- **Built on minshop** (https://github.com/ddyy/minshop, MIT, Daniel Yang). We copy its code in, credit it, and build a more advanced version on top.
- **For merchants and shoppers worldwide.** No country is the default audience.
- **WhatsApp checkout and cash on delivery are out.** Checkout is what minshop provides, with Stripe as the main method.
- **Several designs.** The first new one uses HyperUI components (MIT); more follow.
- **Flagship designs (Task 12) have a numbered registry** (`docs/designs/README.md`). Two have shipped: **01 Stillwell** (warm photo-led editorial) then **02 Dotparade** (bold colour and illustrated collections). Six more (04 Pantry, 05 Bloom, 06 Terrain, 09 Paperhouse, 10 Gallery, 11 Singular) were built in parallel; numbers 03, 07, 08 and 12 are skipped. Task 12 runs remote-only in one checkout and uses strict existing store settings and models.
- **Public template previews (Task 13)** use fictional shops rendered from the real designs. Visitors can simulate checkout in their browser and carry a design into first-run setup. Preview products stay separate from the optional merchant seed catalog.
- **One store per deployment**, tried out with a demo store.
- **StoreKit MCP is the confirmed name for v0.1.** The maintainer confirmed it for launch on 29 December 2026 after considering potential confusion with Apple’s StoreKit framework.

## What minshop already gives us

Storefront, cart, search, categories, product variants, admin, orders, refunds, customers, shipping zones, tax, discount codes, order email, pages, media library, three designs, and an MCP server for products and orders.

## What we add for v0.1

1. Change the store's design from Admin or over MCP, without a rebuild. In minshop it is a build-time setting.
2. New designs, starting with HyperUI.
3. Choose the store currency during setup. In minshop it is set in source code.
4. MCP tools for the rest of the store: settings, design, categories, images, pages and shipping. minshop's cover products and orders only.
5. A clear setup path, tested on a real free Cloudflare account.
6. A photo and description for every demo product.
7. Independent checkout and order testing, then a fresh deployment with real AI clients before an approved public launch.

## Later

Translated storefronts, more payment providers, and further designs.

### Featured storefronts

Template demos open on an optional homepage merchants can select during setup or later in Settings. Visitors can browse collections, open the full catalog and inspect product details before choosing a design. The twelve fictional products per preview stay on the website. Store setup still offers an empty store or the shared 30-product catalog.
