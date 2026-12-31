# 11 — Singular (`singular`)

[Design registry](README.md) · [Desktop preview](singular/preview.webp)

These screenshots show the opening sections of the same disposable demo store at 1440 and 390 pixels. The demo puts the Merino Wool Beanie first and uses three merchant navigation links. The theme uses store data and the existing checkout controls.

| Page | Desktop | Phone |
| --- | --- | --- |
| Home | ![Singular Home on desktop](singular/home-desktop.webp) | ![Singular Home on phone](singular/home-phone.webp) |
| Collection | ![Singular Collection on desktop](singular/category-desktop.webp) | ![Singular Collection on phone](singular/category-phone.webp) |
| Product | ![Singular Product on desktop](singular/product-desktop.webp) | ![Singular Product on phone](singular/product-phone.webp) |

## Original design brief


- **Status** Implemented. The following notes describe the initial direction. See the screenshots above and [source](../../src/themes/singular) for the finished layout.
- **Theme id:** `singular` (folder `src/themes/singular/`), appended to `DESIGNS` (`name: 'Singular'`).
- **Direction:** a spotlight stage for a store with one hero product or a tiny curated catalog — dramatic scale, radial stage lighting in pure CSS and minimal chrome, that also scales cleanly to 30 products.

## Reference to study (patterns only — copy nothing)

- **[Shopify Spotlight](https://themes.shopify.com/themes/spotlight)** ([Spotlight preset](https://themes.shopify.com/themes/spotlight/presets/spotlight)) — study how a minimalist theme puts a single product or tight collection at monumental scale, strips away merchandising noise, and keeps the path to viewing/buying the product immediate. Do not copy Spotlight's Liquid/CSS, color schemes, typography files or demo assets.
- Unlike Shopify Spotlight (which assumes a 1-product store everywhere), Singular must stay elegant for 1 product **and** for StoreKit's 30-product demo catalog by branching purely on `model.products.length` and `model.trail` from the existing `CatalogPageModel`.

## Look and tokens

Warm gallery-dusk stage pool: soft stone-grey surround, luminous pearl light pool behind the hero piece (pure `radial-gradient`), carbon-black ink, one deep ink brand colour for buttons, warm amber link accent. One dark theatrical hero stage (`#141519`) contrasted against quiet pearl product cards below.

```css
@theme {
  --color-brand: #141519;
  --color-brand-hover: #2e3038;
  --color-ink: #141519;
  --color-accent: #8f4f0e;
  --color-paper: #efece5;
  --color-line: #d8d3c8;
  --color-surface: #faf9f6;
  --color-muted: #4c4a45;
  --color-faint: #5e5b54;
  --color-on-brand: #ffffff;
  --font-sans: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --font-serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  --radius-md: 0.5rem;
  --radius-lg: 1rem;
}
:root {
  --page-max: 82rem; --page-pad-x: 1.25rem; --page-pad-y: 2.5rem;
  --focus-ring: #8f4f0e;
}
```
Inside `.singular-stage` (dark `#141519` stage) set `color: #f7f4ed; --focus-ring: #ffd08a;` and style links inside it explicitly `color: #ffd08a` or `#f7f4ed` with underline so they never inherit dark `--color-accent`/`--color-ink` on near-black (`#8f4f0e` on `#141519` would fail contrast badly — explicitly override link colours inside dark stage!). Also verify core header/checkout pages (light background outside stage) use `--color-accent: #8f4f0e` which passes ~5.4:1 on `#efece5` and ~6.5:1 on `#faf9f6`.

### Spotlight light pool (`.singular-pool` in `tokens.css`, pure CSS — zero images)

`background: radial-gradient(closest-side circle at 50% 46%, #ffffff 0%, #fbf9f4 48%, #efece5 100%);` inside a rounded container. On dark stage `.singular-stage` use a cool-white pool: `radial-gradient(ellipse 60% 65% at 50% 45%, rgb(255 255 255 / 0.14) 0%, rgb(255 255 255 / 0.04) 55%, transparent 100%)` behind the product image card so the product floats in a beam of light.

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** minimal floating-clean bar on `--color-paper` with no heavy chrome. Desktop (`lg+`): balanced flex row — `<StoreNav>` on left (`class` + `disclosureClass` styled minimal), centered `model.logo` (`<StoreImage>`) or `model.storeName` wordmark (`text-lg md:text-xl font-semibold tracking-[-0.03em]`), right cluster `<StoreSearch>` (`w-36 xl:w-44`), `<StoreCartControl>` and `<StoreAccountControl>` as quiet text/icon buttons with 44px tap targets. **Do not** use absolute-positioned centered logo that overlaps nav links when merchant has many links: use a 3-part grid/flex row (`flex justify-between items-center gap-4`) with wordmark non-shrinking (`shrink-0`) and if `headerLinks` sum is long use mobile disclosure (check `default/Header.astro` `roomForLinks`). On phone: clean row 1 with disclosure trigger / wordmark / cart, row 2 `<StoreSearch>` full width if nav doesn't contain search — never hide `<StoreSearch>` behind JS-only icons; it is a GET form and must work without JS.
- **Catalog (`Catalog.astro`) — two deliberate modes:**
  - **Mode A — Featured spotlight (`model.trail.length === 0 && model.products.length > 0`):**
    1. **Dark spotlight stage** (`.singular-stage`, full-container-bleed `margin-inline: calc(-1 * var(--page-pad-x))` or inset rounded-2xl card — inset rounded stage inside margins is safer for focus rings and never causes horizontal scrollbar): centered column on phone, `lg:grid lg:grid-cols-12 lg:items-center` on desktop (text 5 cols, stage 7 cols). Text side: `model.eyebrow` in small warm-amber uppercase (`#f3c98b` on dark `#141519` — contrast ~9:1), `model.heading` in large tight sans (`text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-[-0.045em] leading-[1.02] text-[#f7f4ed]`) with optional short static serif italic subline? Avoid hardcoded marketing claims — use `model.products[0].name` in `font-serif italic text-2xl text-[#f3c98b]` + `model.products[0].formattedPrice` as the concrete subtitle, and one bold pill `<a href={model.products[0].href}>` with `background: #f7f4ed; color: #141519` reading "View product" (generic label — never say "Add to cart" since this is a link to product page, not a cart form!). Right side: `.singular-pool` or dark radial stage containing `<a href={model.products[0].href}>` wrapping `<StoreImage image={model.products[0].image} class="w-full" sizes="(min-width: 64rem) 50vw, 92vw" />` on a clean pearl card mat (`background: #faf9f6; border-radius: var(--radius-lg)`) so product photography sits on consistent bright ground inside the dark stage regardless of transparent or white backgrounds. Focus ring on hero `<a>` uses `--focus-ring: #ffd08a` from `.singular-stage`.
    2. **Quiet sort & category strip:** `model.categories` (when non-empty) as clean minimal centered text links separated by space, plus `<CatalogSort>` and `<CatalogPagination>` rendered in a slim unobtrusive bar **so pagination never disappears on multi-page catalogs**. `<CatalogTrail>` is empty here by branch condition (only render if `trail.length > 0`).
    3. **Rest of the collection (`model.products.slice(1)`):** pass `model.products.slice(1)` to `ProductGrid` **only when `model.products.length > 1`** (`products` on `Catalog` — slice safely). Never render an empty "More pieces" heading above a 1-item array or above 0 items: if `model.products.length === 1`, render no second grid and no empty heading at all (page is hero + optional categories + sort/pagination). When present, grid is `grid-cols-2 lg:grid-cols-3` on pearl `--color-surface` cards with generous rounded corners (`--radius-lg`) and lots of padding (`p-4 md:p-6`) — never stretch a single leftover card full-width (`ProductGrid` normal CSS grid keeps it 1 track wide).
    4. **Empty catalog (`model.products.length === 0`):** skip stage entirely; show centered serene header with `model.heading`, `role="status"` empty state and `model.categories` links if any.
  - **Mode B — Category or `/products` dense/standard (`model.trail.length > 0`, or when merchant visits `/products` — note `Catalog.astro` cannot read `Astro.url`, so `model.trail.length` is your only contract-sanctioned signal on `/` vs category; `/products` has empty `trail` like `/` per `CUSTOMIZING.md`):** document this clearly in code comment — both `/` and `/products` share top-level `trail`-empty layout (allowed and expected per `CUSTOMIZING.md`: "`Catalog.astro` renders `/`, `/products`, and every category page"). For `model.trail.length > 0`: compact centered stage header on pale `.singular-pool` (no dark hero on every category page — `<CatalogTrail>` at top in small links, `model.heading` in `text-3xl md:text-5xl font-semibold tracking-tight` centered or left-aligned consistently, child `model.categories` as quiet underlined links if non-empty), then `ProductGrid` (`grid-cols-2 md:grid-cols-3` — 3 columns, never 4 tiny cards, and clean partial rows for 1–4 items), `<CatalogSort>` + `<CatalogPagination>` in slim understated pill bars.
  - **Product card (`ProductCardModel`):** pearl `--color-surface` card (`background: #faf9f6`, `border-radius: var(--radius-lg)`, `border: 1px solid var(--color-line)`, padded image well + roomy text block below): `card.name` `text-base md:text-lg font-medium tracking-[-0.02em]`, `card.formattedPrice` in `tabular-nums text-sm md:text-base text-muted` (contrast ≥ 5:1 on `#faf9f6`), `!card.inStock` small dark-pill or outlined pill "Sold out" (`background: #e8e4dc; color: #3d3b36` — ≥ 7:1). Hover: subtle shadow `0 20px 40px -28px rgb(20 21 25 / 0.35)` and gentle card lift (disabled under reduced motion). Pass `sizes="(min-width: 64rem) 28vw, (min-width: 48rem) 40vw, 45vw"` matching 3-col grid.
- **Product detail (`ProductDetailModel` + `ProductPurchaseModel`):** product theatre. Wide stage layout (`lg:grid-cols-12` → gallery 7 cols inside large `.singular-pool` rounded-3xl stage mat `padding: clamp(1rem, 4vw, 3.5rem)`, purchase 5 cols generous open column with no boxed card border). Keep `<ProductGallery>` (`sizes="(min-width: 64rem) 48vw, 92vw"`). Purchase column: `model.categories` tiny tracked uppercase links (`text-brand` or `text-muted` — check contrast), oversized `h1` `text-4xl md:text-6xl font-semibold tracking-[-0.045em] leading-[1.03]` (`overflow-wrap: break-word` for long single-word names), price in clean `text-3xl tabular-nums` with `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}` and `priceVaries` "from " span, `data-low-stock` amber-brown `#8f4f0e` note (contrast > 5:1 on `--color-paper`/`#faf9f6`), `model.error` clear dark-bordered alert on `#fff3e2` with `#5f3408` text, `model.digitalDelivery` understated pill when true, `<ProductPurchaseForm model={purchase} />` inside `.singular-buy` (`tokens.css` descendant selectors: large `min-height: 3.5rem` full-width primary submit with `border-radius: 999px` pill, `background: var(--color-brand); color: var(--color-on-brand)` and clearly visible secondary Buy now outline pill — never override `showBuyNow`/`showAddToCart`/`soldOut`). Below: `model.descriptionHtml` in centered narrow measure `.markdown-content` (`margin-inline: auto; max-width: 40rem`) with generous line-height (`--prose-leading: 1.85`). Related (`model.related.length > 0`): dynamic column feel — use `grid-cols-2 md:grid-cols-3` inside a capped container and render `<ProductGrid cards={model.related} />`? **Careful:** `ProductGrid` takes `{ cards }` and renders its own `<ul>` grid classes — either use `<ProductGrid cards={model.related} />` (allowed — `ProductGrid` is a theme-owned template!) and let its card count handle 1–N related items, or map `model.related` into `<ProductCard card={card} headingLevel="h3" />` with grid cols chosen by `model.related.length` (`grid-cols-2` when 1–2, `md:grid-cols-3` when 3+ — never `lg:grid-cols-4` with 1 lonely related item stretching huge). Keep `headingLevel="h3"` or appropriate outline level.
- **Content page & Footer:** `ContentPage` uses `default/ContentPage.astro` exact structure and `model.layoutStyle`. Footer minimal centered column on `--color-paper` with hairline top rule: wordmark, quiet `model.footerLinks` row (`flex flex-wrap justify-center gap-x-6 gap-y-2`), store attribution consistent with other themes; muted text `var(--color-muted)` ≥ 4.5:1 on paper.

## How it differs from shipped designs and other briefs

`studio` is near-black minimalist across the whole site with large image tiles; `lab` is soft grey gadget tiles; Spotlight-style minimalism alone would look like `studio` if all dark. Singular is **one dramatic dark theatrical spotlight stage on homepage around `products[0]` (with its real name and price), floating over a warm pearl-and-stone site with generous negative space, huge tight-tracked titles and radial light pools — and explicit layout modes for 1 product vs 30**.

## Edge cases & specific checks

- **1 product total:** homepage renders hero for `products[0]` and **no** "More" section, no orphaned grid lines and no empty headings. Product detail for that same product still shows all purchase controls cleanly (no duplicate broken buy buttons on homepage).
- **0 products:** no hero `<StoreImage>` access (`model.products[0]` guarded) — clean empty `role="status"` page.
- **2 products:** hero takes `products[0]`, remaining `slice(1)` renders 1 card in `grid-cols-2 lg:grid-cols-3` — confirm that single second card sits at left track (or centered via `justify-items` — choose left-aligned for predictability and add max-width on grid container so it doesn't look lost).
- **Dark stage contrast & focus:** check every text/link inside `.singular-stage` against `#141519` (text `#f7f4ed`, amber labels `#f3c98b`, focus ring `#ffd08a` — never inherit dark `--color-accent` or `--color-ink` utilities inside `.singular-stage`; override via `.singular-stage a { color: inherit }` or explicit light utility classes on those links in the template).
- **Catalog sort/pagination present even with hero:** test a 30-product catalog across page 1 and page 2 — pagination links must work and `rel=prev`/`next` from `<CatalogPagination>` stay intact (never `display: none` pagination on homepage hero!).

## Assets and provenance

**No bundled raster images or external fonts.** Spotlight pools and dark stage lighting are pure CSS `radial-gradient`; hero uses `model.products[0].image` via `<StoreImage>` on a pearl mat. Never copy Shopify Spotlight demo photos. Zero rows needed in `docs/designs/assets.md`.
