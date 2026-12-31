# 02 — Tutti (`tutti`)

- **Status:** **Approved — built second, immediately after 01 Stillwell merges.** Branch: `task/12-tutti` cut from latest `origin/main` in the same single remote checkout (never stacked on unmerged Stillwell unless stated).
- **Theme id:** `tutti` (folder `src/themes/tutti/`). Append to `DESIGNS` in `src/features/design/designs.ts` after `stillwell` when ready (`name: 'Tutti'`).
- **Direction:** bold colour blocking, oversized numbered collection index and original illustrated collection motifs.

## References to study (patterns only — copy nothing)

- **[BAGGU](https://www.baggu.com/)** — study how saturated colour fields, chunky playful product grouping and unapologetically graphic collection tiles make browsing feel joyful and immediate. (Note: `baggu.com` rate-limits some bots with HTTP 429; it is the live brand site.)
- **[WooCommerce Purple](https://woocommerce.com/products/purple/)** (`<title>Purple - WooCommerce Marketplace</title>` verified) — study its bold purple brand confidence, high-impact hero blocks and clear storefront-to-collection call-to-action rhythm within a WooCommerce-style shopping flow.
- Copy **no** BAGGU or Purple code, illustrations, bag/fruit artwork, photography, logos or fonts. Tutti's illustrations below are original geometric shapes you draw yourself.

## Look and tokens

Warm cream canvas so bright tiles pop and core checkout pages stay clean, deep aubergine ink, saturated purple primary brand, vermilion accent, chunky 2px ink outlines on `.tutti-*` elements, sticker-like solid offset shadows, heavy grotesk headings with tight tracking, mono index numerals.

```css
@theme {
  --color-brand: #5b2be0;
  --color-brand-hover: #4620b8;
  --color-ink: #1b1425;
  --color-accent: #b92d17;
  --color-paper: #fbf6ee;
  --color-line: #ddd5e6;
  --color-surface: #ffffff;
  --color-muted: #4f4659;
  --color-faint: #5f556b;
  --color-on-brand: #ffffff;
  --font-sans: 'Avenir Next', 'Segoe UI', ui-sans-serif, system-ui, sans-serif;
  --font-serif: Georgia, 'Times New Roman', serif;
  --radius-md: 0.75rem;
  --radius-lg: 1.25rem;
}
:root {
  --page-max: 80rem; --page-pad-x: 1.25rem; --page-pad-y: 2.5rem;
  --focus-ring: #5b2be0;
}
```
Note `--color-line` stays soft lavender-grey for core checkout dividers; Tutti's signature `2px solid #1b1425` borders belong on `.tutti-card`, `.tutti-tile`, `.tutti-btn` classes in `tokens.css`, not on `--color-line` (so checkout forms don't get heavy black boxes). Accent `#b92d17` passes ~4.8:1 on `#fbf6ee` — check before lightening.

### Tutti swatch classes (in `tokens.css`, always pair background with the exact text colour listed)

| Class | Background | Text / motif ink | Use |
| --- | --- | --- | --- |
| `.tutti-swatch-0` | `#d9ccff` (lilac) | `#1b1425` | Collection tiles, badges |
| `.tutti-swatch-1` | `#ffd24a` (marigold) | `#1b1425` | Sale-free "Sold out" sticker (`Sold out` in ink — high contrast) and highlight bands |
| `.tutti-swatch-2` | `#8fe3b0` (mint) | `#1b1425` | Collection tiles, hover chips |
| `.tutti-swatch-3` | `#ff7a59` (coral) | `#1b1425` | Hero side panel (ink on coral ≈ 6:1 — **no white text on coral**) |
| `.tutti-swatch-4` | `#2d43d6` (cobalt) | `#ffffff` | Deep accent tile — set `--focus-ring: #ffd24a` inside it so focus ring contrasts on blue |
| `.tutti-swatch-5` | `#a8dcff` (sky) | `#1b1425` | Soft contrast tile |

Rotate swatches deterministically by array index (`i % 6`), never by category slug or hardcoded category name.

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** optional thick marigold (`#ffd24a` + ink text) announcement bar when `model.announcement` set. Main bar: `--color-paper` with bottom `2px solid #1b1425` line; chunky rounded store wordmark (heavy sans `font-extrabold tracking-tight`) or `model.logo` via `<StoreImage>`; `<StoreNav>` pills (`class` + `disclosureClass`) with hover lilac pill fill; `<StoreSearch>` styled as rounded-full search input with 2px ink border on desktop (on phone place `<StoreSearch>` in its own full-width row below the top bar — never crush the search input to 60px beside nav + cart); `<StoreCartControl>` as a bold purple pill with ink focus ring and `<StoreAccountControl>` beside it when `model.account.enabled`. Keep all four controls (`StoreNav`, `StoreSearch`, `StoreCartControl`, `StoreAccountControl`) and never drop `data-cart-open` / `data-cart-count-label`.
- **Collection illustrations (`CollectionMotif.astro` inside `src/themes/tutti/`):** create a tiny theme-local component accepting `{ index: number; class?: string }` that renders one of **6 original inline `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">` motifs** chosen by `Math.abs(index) % 6`: e.g. (0) stacked pebble arches, (1) smiling-free abstract 8-point starburst over circle, (2) wavy ribbon stripes, (3) geometric tulip-like leaf-and-circle botanical (pure circles/arcs), (4) checkerboard corner with orbit dot, (5) concentric quarter-sun with triangle rays. Draw them with simple `<circle>`, `<rect>`, `<path>` primitives in `currentColor` / `fill` — 100% your own geometry. Never trace BAGGU's icons or Purple's artwork.
- **Catalog homepage (`/` `/products` when `model.trail.length === 0`):**
  1. **Colour-block hero** (`--color-paper` page with a rounded-3xl bordered hero block in lilac `#d9ccff` + ink text): left 7 cols `model.eyebrow` in a rotated (`-2deg`, static — no animation needed) marigold sticker badge, `model.heading` in `font-extrabold` `clamp(2.5rem, 6vw, 5rem)` `tracking-[-0.04em] leading-[0.98]`, plus a big purple pill `<a href="#tutti-products">Shop all</a>`? **Do not hardcode `#tutti-products` unless you put `id="tutti-products"` on the product grid section** — if you add that anchor id, keep keyboard focus sensible; an even simpler primary CTA is linking to the first category `model.categories[0]` when present or omitting CTA link and letting collections do the work (preferred — no self-page anchor needed). Right 5 cols: bold collage of three overlapping rounded shapes (pure CSS circles/arches in coral, mint, purple) with `<CollectionMotif index={0} />` — zero product-photo assumptions.
  2. **Numbered collection index** (`model.categories.length > 0`): section label "Collections" (`h2`, `text-2xl font-extrabold`) + responsive grid (`grid-cols-2 lg:grid-cols-4` for 4+ categories; use `sm:grid-cols-2 lg:grid-cols-3` or flex-wrap with `minmax(14rem, 1fr)` for 2–3 categories so 2 categories don't leave 2 blank columns — `grid` with `repeat(auto-fill, minmax(min(100%, 16rem), 1fr))` via a `.tutti-collections` rule in `tokens.css` is clean and handles 1..N categories naturally!). Each `<li>` is a full-card `<a href={cat.href}>` with `tutti-swatch-{i % 6}` background, `2px` ink border, mono index `String(i + 1).padStart(2, '0')` (`01`, `02` …), `<CollectionMotif index={i} />` on top and `cat.text` in `text-xl font-extrabold` below. Hover: `transform: translate(-2px, -2px)` + hard shadow `6px 6px 0 #1b1425` (disabled under `prefers-reduced-motion: reduce`), plus visible focus ring.
  3. **Product grid** (`id="tutti-grid"` on section): `<CatalogSort>` in pill-bordered buttons, `ProductGrid` (`grid-cols-2 lg:grid-cols-4` — or 3 cols for chunkier cards; 4 cols suits Tutti's graphic punch, 2 cols phone), `<CatalogPagination>` as chunky numbered/pill buttons (keep `rel`/`aria-current` from control). When `model.products.length === 0`, show bold bordered `role="status"` panel in mint/lilac (not blank space).
- **Product card & grid (`ProductCardModel`):** `<li>` with `.tutti-card` (white `--color-surface`, `2px solid #1b1425`, `border-radius: var(--radius-lg)`), photo inside a soft tint well (`#f3eefc`) with `overflow-hidden` on inner image wrapper only (keep `<a>` focus outline outside clipping or add `.tutti-card:focus-within` outline on `<li>` so ring isn't cut off!), bold product name (`font-bold text-base md:text-lg leading-snug`) and heavy tabular price (`font-extrabold`). `!card.inStock`: marigold `.tutti-swatch-1` sticker "Sold out" absolutely positioned top-left with `2px` ink border and ink text (never red text on coral photo). Pass `sizes` matching 4-col desktop (~22vw) / 2-col phone (~45vw).
- **Category pages (`model.trail.length > 0`):** `<CatalogTrail>` inside a white 2px-bordered pill bar (breadcrumb links with ink underlines on hover); compact coral or lilac heading block (`model.heading` in heavy sans, smaller `clamp(2rem, 4vw, 3.25rem)` than homepage so first row of products appears quickly on phone); child categories (`model.categories`) as small swatch chips with `<CollectionMotif>` omitted (too big for chips) or mini 12px dot in currentColor; then sort + grid + pagination.
- **Product detail (`ProductDetailModel` + `ProductPurchaseModel`):** playful but crisp. Left (`lg:col-span-7`): `<ProductGallery>` framed in white card with `2px solid #1b1425` and hard offset shadow (`8px 8px 0 #d9ccff` decorative shadow on wrapper — never on `<a>` focus ring). Right (`lg:col-span-5`): `model.categories` as lilac/mint pill links, chunky `h1` `font-extrabold text-4xl md:text-5xl tracking-tight`, price row with `data-price-display`, `data-base`, `data-currency` and `priceVaries` "from " label, `model.lowStock` in a marigold pill with `data-low-stock` ("Low stock — grab it" or simple "Low stock"), `model.error` in coral-bordered alert box (`#fff0eb` bg, `#7a1f10` text — check ≥4.5:1), `<ProductPurchaseForm model={purchase} />` wrapped in `.tutti-buy` where `tokens.css` gives buttons thick 2px ink borders, purple brand background with white text on primary button, generous radius and visible focus rings (inspect rendered control markup locally to target its classes accurately). `model.digitalDelivery` gets a mint sticker badge. `model.descriptionHtml` in a clean white rounded section with `.markdown-content`. Related cards (`model.related`) in `ProductCard` with `headingLevel="h3"`.
- **Footer:** deep aubergine band (`background: #1b1425; color: #fbf6ee`, set `--focus-ring: #ffd24a` on footer class so focus rings glow visibly on dark!) with `model.footerLinks` in bright cream columns, big wordmark echo and `StorefrontShellModel`-consistent store attribution matching other themes. Ensure muted footer text is `#d6cde0` (≥ 8:1 on `#1b1425`), not dim grey.

## How it differs from shipped designs and Stillwell

`corner` is neat white + green sidebar; `market` is dense practical; Stillwell is quiet linen/olive serif. Tutti is **loud purple/marigold/lilac colour fields, 2px ink cartoon-retail outlines, hard offset shadows, heavy grotesk type and a numbered illustrated category index**.

## Edge cases & specific checks

- **1, 2 or 3 categories:** `auto-fill`/`auto-fit` minmax collection grid + max-width cap so 2 category cards don't stretch absurdly wide — test 0, 1, 2, 3, 6 categories.
- **1 or 2 products:** 4-col grid must leave clean empty tracks without stretched cards (`grid` auto tracks handle this — never use `justify-around` flex that spreads 2 cards to opposite screen edges on desktop).
- **Contrast on swatches:** run a manual contrast check on `.tutti-swatch-4` (white on `#2d43d6` ≈ 7.8:1) and confirm **ink** text on coral `#ff7a59` and marigold `#ffd24a` (never white text on coral/marigold).
- **Mobile 360px:** sticker badges and rotated `model.eyebrow` badge must stay inside viewport (`max-width: 100%`, no rotated overflow past `100vw`); 2-col card titles of 5+ words must not push price out of card.

## Assets and provenance

**No bundled raster images or external fonts.** All illustration is hand-written inline `<svg>` primitives in `CollectionMotif.astro` (original geometry, MIT repo license of this project) and pure CSS shapes. Product photos come from `card.image` / `model.images` via `<StoreImage>` / `<ProductGallery>`. No external assets needed in `docs/designs/assets.md` beyond noting "Original inline SVG motifs only".
