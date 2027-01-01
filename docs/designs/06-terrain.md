# 06 — Terrain (`terrain`)

[Design registry](README.md) · [Desktop preview](terrain/preview.webp)

These screenshots show the opening sections of the same disposable demo store at 1440 and 390 pixels. The demo puts the Merino Wool Beanie first and uses three merchant navigation links. The theme uses store data and the existing checkout controls.

| Page | Desktop | Phone |
| --- | --- | --- |
| Home | ![Terrain Home on desktop](terrain/home-desktop.webp) | ![Terrain Home on phone](terrain/home-phone.webp) |
| Collection | ![Terrain Collection on desktop](terrain/category-desktop.webp) | ![Terrain Collection on phone](terrain/category-phone.webp) |
| Product | ![Terrain Product on desktop](terrain/product-desktop.webp) | ![Terrain Product on phone](terrain/product-phone.webp) |

## Original design brief


- **Status** Implemented. The following notes describe the initial direction. See the screenshots above and [source](../../src/themes/terrain) for the finished layout.
- **Theme id:** `terrain` (folder `src/themes/terrain/`), appended to `DESIGNS` (`name: 'Terrain'`).
- **Direction:** rugged outdoor and technical utility — stone, pine and charcoal surfaces, high-visibility signal accents, crisp utilitarian type and an unmissable, spec-clear purchase stage.

## References to study (patterns only — copy nothing)

- **[Patagonia](https://www.patagonia.com/)** — study how outdoor retail foregrounds availability and variant choice, uses bold category navigation and grounded utilitarian typography, and treats product pages as clear gear buy stations rather than luxury ads. Do not copy Patagonia's activism copy, Fitz Roy logo/skyline motif, photography, product names or environmental claims.
- **[Shopify Concept — Extreme preset](https://themes.shopify.com/themes/concept/presets/extreme)** (verified HTTP 200; theme base [Concept](https://themes.shopify.com/themes/concept)) — study its high-energy, high-contrast extreme/outdoor merchandising: sharp grid blocks, aggressive headline scale and punchy action buttons.
- Never use Patagonia trademarks, "Patagonia"-style sky-mountain outlines, copied photography or unverified durability claims ("waterproof to 20k", "lifetime warranty") — render only real model fields.

## Look and tokens

Weathered granite-stone background, crisp white equipment cards, deep pine-charcoal ink and brand fills, safety-rust link accent and a dedicated high-visibility signal-orange surface class for labels/badges (with dark text, never white on bright orange). Low radii (`2px`–`6px`) and precise technical hairlines.

```css
@theme {
  --color-brand: #233629;
  --color-brand-hover: #18261c;
  --color-ink: #1c221d;
  --color-accent: #b23a0e;
  --color-paper: #f2f1ec;
  --color-line: #cfd3ca;
  --color-surface: #ffffff;
  --color-muted: #475147;
  --color-faint: #586258;
  --color-on-brand: #f6f7f2;
  --font-sans: 'Helvetica Neue', 'Segoe UI', ui-sans-serif, system-ui, Arial, sans-serif;
  --font-serif: 'Rockwell', 'Roboto Slab', Georgia, serif;
  --radius-md: 0.25rem;
  --radius-lg: 0.5rem;
}
:root {
  --page-max: 84rem; --page-pad-x: 1.25rem; --page-pad-y: 2.5rem;
  --focus-ring: #b23a0e;
  --prose-measure: 50rem;
}
```
Signal surface `.terrain-signal` in `tokens.css`: `background: #f26a1b; color: #1a1e19;` (ink on `#f26a1b` ≈ 5.8:1 — verify; never put `#ffffff` text on `#f26a1b`, which is ~3:1 and fails AA). Inside deep-pine blocks (announcement bar, dark footer) set `--focus-ring: #ffb547` and use `#f2f1ec` text (contrast > 12:1 on `#233629`).

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** utility-strip top bar when `model.announcement` set — deep pine `#233629` background, `#f2f1ec` bold small text, link underline, yellow-amber focus ring inside strip. Main bar on stone `--color-paper` with `2px solid var(--color-ink)` bottom rule: bold uppercase tracked wordmark (`model.storeName` in `font-black uppercase tracking-[-0.02em]` or `model.logo` via `<StoreImage>`), `<StoreNav>` (`class` + `disclosureClass`) in compact uppercase medium-weight links (`text-xs sm:text-sm font-bold uppercase tracking-wider`, active/hover bottom bar), `<StoreSearch>` with squared corners and 1px ink border (`w-full` on phone in its own second row, `w-48` on desktop), `<StoreCartControl>` as solid pine block button and `<StoreAccountControl>` guarded by `model.account.enabled`. Ensure header controls never wrap into a 4-line mess at 768px: switch to disclosure below `lg` using `StoreNav`'s `class`/`disclosureClass` (check how `StoreNav` breakpoint classes behave — if `StoreNav` uses its own built-in `md:` breakpoint, style around its actual classes rather than fighting them with `!important` overrides; read `src/features/storefront/controls/StoreNav.astro` before writing header markup).
- **Catalog (`Catalog.astro`):**
  - **Category tabs bar (`model.categories.length > 0`):** crisp utilitarian horizontal tab strip with thick bottom track line (`border-bottom: 2px solid var(--color-line)`), each `<a>` padded `px-4 py-3 text-sm font-bold uppercase tracking-wide`. Prefer **flex-wrap** over `overflow-x: auto` on phone so keyboard focus is never clipped; style with strong hover underline and clear separation.
  - **Heading block:** `<CatalogTrail>` (required when `trail.length > 0`) in small mono-ish/sans breadcrumb links; `model.eyebrow` in `.terrain-signal` inline-block micro badge (`px-2 py-0.5 text-xs font-black uppercase tracking-wider`, only when non-empty); `model.heading` in heavy uppercase grotesk (`font-black uppercase tracking-[-0.03em] text-3xl md:text-5xl leading-none` — test long category names like "Weatherproof insulated outer layers" so long words wrap with `break-words` or normal `overflow-wrap: break-word` and never cause horizontal scroll at 360px).
  - **Product grid:** `grid-cols-2 lg:grid-cols-4` (`gap-4 md:gap-6`), squared cards on `--color-surface` with `1px solid var(--color-line)` and hover border `--color-ink`. Photo in light stone well `#e8e9e3` (`overflow-hidden` on inner wrapper only; focus outline on `<a>` outside it or `:focus-within` outline on `<li>`). Body `p-4`: top row category-free (no fake tags!) — just product name (`text-sm md:text-base font-bold leading-snug`, clamp visually? **never CSS line-clamp names without care** — allow names to wrap so merchants' full names stay readable; instead let row heights align via grid or flex natural alignment), bottom row flex justify-between items-end with `formattedPrice` in `text-base md:text-lg font-extrabold tabular-nums` and a crisp status tag: in-stock shows nothing noisy or a tiny pine dot + "In stock" text on desktop (`text-xs font-semibold text-brand`), out-of-stock shows `.terrain-signal` rectangular tag "Sold out" (`px-2 py-0.5 text-[11px] font-black uppercase`) — text label always present for sold-out, never colour alone. Pass `sizes="(min-width: 64rem) 23vw, (min-width: 40rem) 30vw, 45vw"`.
  - `<CatalogSort>` in squared technical buttons with active state filled `--color-ink` + `text-white` (plus `aria-current`/control classes); `<CatalogPagination>` squared numbered blocks with high-contrast focus. Empty state: stone-bordered box with thick left `.terrain-signal` bar and `role="status"`.
- **Product detail:** expedition buy station. Two columns on desktop (`lg:grid-cols-12`: gallery `lg:col-span-7`, buy column `lg:col-span-5`). Left: `<ProductGallery>` framed in crisp `1px solid var(--color-line)` on `--color-surface` (`sizes="(min-width: 64rem) 56vw, 100vw"`). Right: `.terrain-buy-col` (`lg:sticky lg:top-6 self-start` — apply sticky to a wrapper around right-column info **only if** total column height is shorter than viewport on desktop; if variants + extras + description make it tall, **do not** make a taller-than-viewport column sticky because bottom of form becomes unreachable by mouse wheel! Safer default: **non-sticky** buy column — skip sticky entirely unless tested with max variants/extras). Contents: `model.backHref` compact back link, `model.categories` in small bold uppercase pine links, `h1` heavy uppercase or bold title (`text-3xl md:text-4xl font-extrabold tracking-tight` — keep normal casing if merchant names are mixed-case prose; uppercase via CSS `uppercase` transforms product names visually, which suits outdoor gear but can obscure stylized brand casing — test with demo names and choose `font-extrabold tracking-tight` without forced uppercase if acronyms look odd), price `text-3xl font-black tabular-nums` keeping `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}` and `priceVaries` "from " span. `data-low-stock` in `.terrain-signal` inline badge with `aria-hidden` triangle SVG; `model.error` in high-contrast alert (`background: #fff4e5; border: 2px solid #b23a0e; color: #6e2305`); `model.digitalDelivery` as bordered mono-ish tag. `<ProductPurchaseForm model={purchase} />` in `.terrain-buy` wrapper: style buttons/inputs via `tokens.css` descendant selectors with `border-radius: var(--radius-md)`, bold uppercase labels, primary submit `background: var(--color-brand); color: var(--color-on-brand)` min-height `3.25rem`, secondary Buy now with `2px solid var(--color-brand)` outline so Add to cart and Buy now are equally unmistakable (never hide either when `purchase.showAddToCart`/`showBuyNow` is true). Below: `model.descriptionHtml` rendered inside `.markdown-content` on a clean white technical-sheet panel (`padding: 2rem`, `--prose-h2-size: 1.25rem` with thick left signal bar via `.terrain-detail .markdown-content h2` or plain bold rules) — **do not invent spec tables** (weight, fabric denier, dimensions are not in models). Related row `headingLevel="h3"` in 4-up desktop / 2-up phone grid.
- **Content page & Footer:** `ContentPage` keeps `<article class="markdown-content" data-page-layout={model.layout} style={model.layoutStyle}>` with utilitarian headings from `--prose-*`. Footer deep pine `#1c2a20` with `--focus-ring: #ffb547`, link colour `#f2f1ec` (contrast > 11:1), secondary text `#c5d1c6` (> 7:1), squared hairline dividers in `#3c5041`.

## How it differs from shipped designs and other briefs

`lab` is soft grey gadget tiles with big rounded cards; `market` is compact neutral utility; `runway` is monochrome fashion posters. Terrain is **outdoor expedition utility: deep pine + signal orange (dark text on orange), sharp squared cards, uppercase bold grotesk labels, explicit stock text tags and technical-sheet product details** — no rounded consumer-tech softness and no Patagonia motifs.

## Edge cases & specific checks

- **Long product names / uppercase width:** all-caps CSS doubles visual width of narrow columns — test longest demo product names at 360px 2-col cards; use `font-bold` without CSS `uppercase` on `card.name` (keep uppercase for labels/headings/badges only).
- **Sticky column trap:** prefer non-sticky buy column so tall variant/extra lists never trap content below viewport fold.
- **Dark footer focus:** verify Tab ring in footer is amber (`#ffb547`) and visible against pine background, and header announcement links over `#233629` also get visible focus.
- **Out-of-stock vs low-stock simultaneously:** `model.lowStock` is gated upstream (`false` when variants exist / sold out) — just render the model booleans as given, never compute your own scarcity logic.

## Assets and provenance

**No bundled raster images or external fonts.** Any corner ticks, warning triangles or mountain-free abstract contour marks are original inline SVG/CSS gradients (do **not** draw Patagonia's sky-line silhouette — generic CSS diagonal cross-hatch texture or pure solid colours are safer and cleaner). Zero rows needed in `docs/designs/assets.md`.
