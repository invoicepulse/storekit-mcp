# Numbered design registry and shared rules (Task 12)

Task 12 builds a family of original storefront designs on top of StoreKit MCP. This file is the canonical registry, build order and shared workflow, quality and licensing contract. `AGENTS.md` (Task 12) and `docs/brief.md` (Decisions) point here.

## Registry

Registry numbers are **planning labels only**. Never use them in theme `id`s, folder names, URLs or class prefixes.

| No. | Design | Theme `id` (when built) | Direction in one line | Shopping / visual references (study only) | Status | Brief |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | **Stillwell** | `stillwell` | Warm photo-led editorial: italic serif accents, magazine hero, calm heritage neutrals | [Shopify Prestige](https://themes.shopify.com/themes/prestige) | **Implemented** | [01-stillwell.md](01-stillwell.md) |
| 02 | **Dotparade** | `tutti` | Bold colour blocking, oversized collection index, playful original illustrations | [BAGGU](https://www.baggu.com/), [WooCommerce Purple](https://woocommerce.com/products/purple/) | **Implemented** | [02-dotparade.md](02-dotparade.md) |
| 04 | **Pantry** | `pantry` | Warm appetising table-to-shelf shop: generous food/craft photography, rounded tiles, clear buying cues | [Shopify Crave](https://themes.shopify.com/themes/crave), [East Fork](https://www.eastfork.com/) | **Implemented** | [04-pantry.md](04-pantry.md) |
| 05 | **Bloom** | `bloom` | Luminous botanical wellness: airy pastel-tinted surfaces, soft glow accents, calm routine-led pacing | [Shopify Sense](https://themes.shopify.com/themes/sense), [Cornerstone Glow preset](https://themes.shopify.com/themes/cornerstone/presets/glow) | **Implemented** | [05-bloom.md](05-bloom.md) |
| 06 | **Terrain** | `terrain` | Rugged outdoor utility: high-contrast stone/olive/charcoal, signal accent, spec-clear purchase stage | [Patagonia](https://www.patagonia.com/), [Concept Extreme preset](https://themes.shopify.com/themes/concept/presets/extreme) | **Implemented** | [06-terrain.md](06-terrain.md) |
| 09 | **Paperhouse** | `paperhouse` | Tactile stationery and leather craft: deckle-warm paper, fine ledger rules, book serif, cognac accents | [Papier](https://www.papier.com/), [Galen Leather](https://www.galenleather.com/) | **Implemented** | [09-paperhouse.md](09-paperhouse.md) |
| 10 | **Gallery** | `gallery` | Bright museum-white print shop: matted thin black frames, exhibition index type, salon-like hanging space | [The Poster Club](https://www.theposterclub.com/), [PSTR Studio](https://www.pstrstudio.com/) | **Implemented** | [10-gallery.md](10-gallery.md) |
| 11 | **Singular** | `singular` | Spotlight stage for one hero product or a tiny curated catalog: dramatic scale, radial light pool, minimal chrome | [Shopify Spotlight](https://themes.shopify.com/themes/spotlight) | **Implemented** | [11-singular.md](11-singular.md) |

**Skipped numbers:** `03`, `07`, `08` and `12` were skipped. Do not write briefs for them, create themes for them or reuse their numbers for any future design. New additions, if the maintainer asks for any beyond this table, take a fresh unused number agreed with the maintainer and are added to this table and `AGENTS.md`.

### Build order

All eight numbered designs have shipped. Future designs can be developed in parallel. Each chat stages one design outside src/themes. Integrate only complete folders in the shared remote checkout because every folder is automatically included in builds. Run all existing checks before merging.

Use an original public name distinct from every reference. Carry that name through Admin, previews, screenshots and PRs. Keep references in the research column and credit reused assets. Dotparade retains the saved ID `tutti` for existing stores.

### Handoff for a new design chat

Read AGENTS.md, this registry, the numbered brief, docs/codebase.md, CUSTOMIZING.md and the current Admin design switch. The brief describes a direction. When an idea depends on unsupported data, drop it. Do not add filters, reviews, swatches, sales messages or shipping promises that the store cannot supply.

**Design chats** each deliver a complete folder in `/tmp/task-12/parallel/<id>/` on the remote machine. Include the seven templates, tokens.css and preview.svg. Send the integrator notes about assets and any gaps. Leave shared files, Git, builds, tests and PRs to the integrator.

**The coordinating chat** integrates these folders as one batch and owns the following steps.

1. Use one remote checkout. Check for existing work and fetch public main before integration. Follow the exact Fireworks Nexus instructions in AGENTS.md. Delegate separate files and independent review in parallel. Never put keys or user details in prompts, git history or public previews.
2. Study the references for browsing ideas only. Design original layouts for the homepage, collection and product on desktop and phone. Use store photos for products. Follow [the asset ledger](assets.md) for new graphics and licence records.
3. Add a folder named for the stable design ID in src/themes. Register the design in src/features/design/designs.ts and reserve its ID in scripts/themes.mjs. Keep existing IDs and merchant settings. Add a 320 × 200 preview.svg. Follow the seven Astro template contracts and keep all design CSS in tokens.css.
4. Work from the supplied models. The same catalog template handles the root, product listing and category pages. Categories supply child links only. The shared product grid also appears in search. The header appears during checkout. Keep the built-in navigation, search, cart, account, sort, trail, pagination, gallery, purchase and image controls.
5. Add the ID to test/integration/flagship-designs.mjs. Run npm run verify. Check phone and desktop navigation, visible keyboard focus, image loading, long names, empty and sparse catalogs, sold-out products and variants. Switch through Admin on one built Worker. Complete a demo purchase with external payments and email blocked.
6. Include a README preview and desktop and phone captures of all three routes. Record the actual checks and any gaps in the PR. Review changes before merging. Update this registry and the handoff.

Keep the shared layout, checkout, Admin, database, seeds and MCP implementation unchanged. Do not add settings, feature flags or routes to support a reference design. Use existing category links for browsing and only the sorting options supplied by the catalog model.

For a development preview in the remote environment, run `npm run dev` with a demo store and open `/?design=stillwell` or `/?design=tutti`. Stop development before running the build or tests. In a built store use Admin → Settings → Design.
