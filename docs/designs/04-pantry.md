# 04 — Pantry (`pantry`)

[Design registry](README.md) · [Desktop preview](pantry/preview.webp)

These screenshots show the opening sections of the same disposable demo store at 1440 and 390 pixels. The demo puts the Merino Wool Beanie first and uses three merchant navigation links. The theme uses store data and the existing checkout controls.

| Page | Desktop | Phone |
| --- | --- | --- |
| Home | ![Pantry Home on desktop](pantry/home-desktop.webp) | ![Pantry Home on phone](pantry/home-phone.webp) |
| Collection | ![Pantry Collection on desktop](pantry/category-desktop.webp) | ![Pantry Collection on phone](pantry/category-phone.webp) |
| Product | ![Pantry Product on desktop](pantry/product-desktop.webp) | ![Pantry Product on phone](pantry/product-phone.webp) |

## Original design brief


- **Status** Implemented. The following notes describe the initial direction. See the screenshots above and [source](../../src/themes/pantry) for the finished layout.
- **Theme id:** `pantry` (folder `src/themes/pantry/`), appended to `DESIGNS` (`name: 'Pantry'`).
- **Direction:** warm, appetising table-to-shelf shopping — generous food/craft photography, rounded tactile tiles, effortless category hopping and a reassuring warm purchase panel.

## References to study (patterns only — copy nothing)

- **[Shopify Crave](https://themes.shopify.com/themes/crave)** ([Crave preset](https://themes.shopify.com/themes/crave/presets/crave)) — study appetite-first product grids, rounded media frames, quick category-pill filtering and clear price/add-to-cart hierarchy for food and consumables.
- **[East Fork](https://www.eastfork.com/)** — study warm ceramics/craft staging, earthy neutral warmth, unhurried product storytelling and how simple category navigation leads into richly photographed goods.

Study layout rhythm and merchandising flow only: never copy Crave Liquid/CSS, East Fork copywriting (no pottery names, glaze names or manifesto lines), photos or brand marks. Pantry uses only the store's real products and copy.

## Look and tokens

Fresh bread-and-ceramics warmth: oat-milk cream background, warm cocoa ink, brick-paprika primary buttons, herb-green links/secondary accents, soft generous radii and pill-shaped category filters.

```css
@theme {
  --color-brand: #a63620;
  --color-brand-hover: #862916;
  --color-ink: #2a1d16;
  --color-accent: #365c3a;
  --color-paper: #fbf6ec;
  --color-line: #e8dccb;
  --color-surface: #fffdf8;
  --color-muted: #58493d;
  --color-faint: #6d5c4e;
  --color-on-brand: #fffaf2;
  --font-sans: 'Avenir Next', ui-rounded, ui-sans-serif, system-ui, sans-serif;
  --font-serif: 'Iowan Old Style', Palatino, Georgia, serif;
  --radius-md: 0.85rem;
  --radius-lg: 1.5rem;
}
:root {
  --page-max: 80rem; --page-pad-x: 1.25rem; --page-pad-y: 2.75rem;
  --focus-ring: #365c3a;
}
```
Check `#a63620` with `#fffaf2` (~6.4:1) and `#365c3a` on `#fbf6ec` (~7:1). Keep `ui-rounded` fallback-safe — if `ui-rounded` renders inconsistently on Linux/Android, fall back cleanly to `'Avenir Next', 'Segoe UI', system-ui, sans-serif` and let heavy weight/rounded shapes carry warmth.

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** warm cream sticky-free or gently sticky header on solid `--color-paper` (avoid sticky backdrop blur on checkout; simple non-sticky or solid opaque sticky is safest) with bottom warm hairline. Logo via `<StoreImage>` or friendly heavy serif/sans `model.storeName`. `<StoreNav>` (`class` + `disclosureClass`) as rounded pill links; `<StoreSearch>` rounded-full pill input with search icon inside label/button of the control (`class` prop only — style via `tokens.css` targeting `.pantry-search` wrapper); `<StoreCartControl>` in paprika `--color-brand` pill (white/cream label) and `<StoreAccountControl>` when enabled. Announcement (`model.announcement`) in soft herb tint `#e6efe2` with `#243f27` text (contrast > 8:1).
- **Catalog (`Catalog.astro`):**
  - Header block: `model.eyebrow` in herb `--color-accent` small semibold label (only when non-empty), warm serif/sans `h1` `model.heading` (`text-3xl md:text-5xl`), `<CatalogTrail>` styled as warm breadcrumb links when `trail.length > 0`. On top-level catalog only (`trail.length === 0`), add a warm welcome sub-strip — **no hardcoded "Artisan pantry" copy that lies about what a merchant sells**; instead show `model.heading` + real `model.categories` pills prominently as the hero, optionally pairing the first 3 category links with large swatch-free illustrated bowls/plates? Keep it pure: skip decorative bowls and let big rounded category pills + a featured first-row photo mosaic carry warmth.
  - **Category filter shelf (`model.categories.length > 0`):** horizontal wrapping pill cloud on desktop, on phone either flex-wrap (`flex flex-wrap gap-2` — **prefer wrap over horizontal scroll** so keyboard users tabbing never scroll a hidden chip out of view behind `overflow-x: auto`, and there is zero horizontal page overflow) of pill `<a href={cat.href}>` with `background: var(--color-surface)`, `1.5px solid var(--color-line)`, hover fill `#f1e5d2`, `border-radius: 999px`, min-height 40px, padding `0.5rem 1rem`, weight 600. Cap excessive lists with clean wrap onto 2 rows — never cut off categories.
  - **Featured shelf lead-in on `/`:** optional wide warm banner above the grid showing up to 3 product photos side-by-side from `model.products.slice(0, 3)` (only render tiles that exist, each wrapped in `<a href={p.href}>` with `<StoreImage sizes="(min-width: 64rem) 32vw, 30vw" />` inside rounded `overflow-hidden` inner div), captioned with actual `p.name` — only on wide screens (`hidden md:grid`) if phone first paint would push products too far down; otherwise skip mosaic and show crisp grid straight away (recommended: skip extra mosaic — Crave/Pantry strength is getting shoppers to buyable products fast).
  - **Grid:** `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` with generous `gap-5 md:gap-7`. Card: `surface` raised card (`background: #fffdf8`, `1px solid #e8dccb`, rounded-3xl via theme radius, soft warm shadow on hover `0 10px 24px -16px rgb(90 50 20 / 0.28)`), image well rounded `overflow-hidden` on inner wrapper (`StoreImage` with `sizes="(min-width: 64rem) 22vw, (min-width: 48rem) 30vw, 44vw"`), body padded `p-4`: product name in semibold warm ink (`group-hover:text-brand`), price in bold tabular sans (`font-semibold`), availability: when `!card.inStock` a soft clay-tinted "Sold out" pill (`bg-[#f8e3dc] text-[#7c2414]` — check ≥ 4.5:1) — never rely on dimming alone to signal sold out (do not apply `opacity-50` to whole card: keeps text contrast above 4.5:1!).
  - `<CatalogSort>` and `<CatalogPagination>` styled in rounded pill buttons with visible border on current option (`sort` model's `current` flag) and proper `aria` from controls. Empty state: warm illustrated-free dashed-border rounded card with `role="status"`.
- **Product detail:** two-column `lg` layout (`7fr 5fr` or `1fr 1fr` with warm panel). Left: `<ProductGallery>` on `--color-surface` rounded-3xl frame (`sizes="(min-width: 64rem) 54vw, 100vw"`). Right: sticky-on-desktop warm `--color-surface` card (`position: sticky; top: 1.5rem` inside `.pantry-buy-panel` only at `min-width: 64rem`, plain static card on phone — never let sticky panel cover footer or clip keyboard focus outline), category links as tiny herb-green text links (`model.categories`), `h1` serif `text-3xl md:text-4xl`, price block with `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}` and `priceVaries` "from " text at `text-3xl font-bold`, `data-low-stock` scarcity line with herb/terracotta warm icon + `text-[#8a3a10]` text (≥ 4.5:1 on `#fffdf8`), `model.error` in warm red-tinted alert, `digitalDelivery` badge when true, `<ProductPurchaseForm model={purchase} />` with `.pantry-buy` styling in `tokens.css` giving large rounded-full/rounded-xl submit buttons (`min-height: 3rem`) and pill-shaped variant radios/selects (verify exact selectors from rendered form in dev). Below: `model.descriptionHtml` in `.markdown-content` with generous measure (`--prose-measure: 44rem`) and warm serif subheads. Related: "More to explore" (generic label) with `ProductCard` `headingLevel="h3"`.
- **Content page & Footer:** content page follows `default/ContentPage.astro` markers (`class="markdown-content"`, `style={model.layoutStyle}`) with warm cream surface card around prose only when `layout` allows merchant width (`style` inline custom props win — do not override `model.layoutStyle` width with `!important`). Footer in soft oat `#f3eadb` with ink text (high contrast, keeps checkout calm) and clean columns for `model.footerLinks`.

## How it differs from shipped designs and Stillwell/Dotparade

`default` is restrained thin-line classic; Stillwell is dramatic editorial italic serif + photo hero; Dotparade is neon-pop 2px ink stickers. Pantry is **soft rounded culinary/retail warmth, paprika + herb accents, pill filter shelf and a card-elevated reassuring purchase panel** — built for food, drink, ceramics and craft consumables without copying East Fork's words or Crave's sections.

## Edge cases & specific checks

- **No categories** (`model.categories` empty on `/products` or leaf category): filter pill row hidden cleanly, sort bar stays aligned (no empty left gap).
- **Many categories (15+):** wrapped pills must stay tidy in max 3 rows of breathing room and never push grid off-screen on phone — wrapping pills handle this naturally.
- **0, 1, 2 cards:** grid `grid-cols-2 lg:grid-cols-4` keeps 1 card at 1/4 desktop width and 1/2 phone width — test that a single card looks intentional (add a subtle max-width or companion category card only from real `model.categories`).
- **Variant labels & long add-on labels** in rounded pill styles: pills for `<select>`/radio labels must wrap text on phone rather than force horizontal overflow.

## Assets and provenance

**No bundled raster images or fonts.** Pure CSS rounded surfaces and pills; product images via `<StoreImage>` / `<ProductGallery>` from the existing demo catalog models. Nothing to add to `docs/designs/assets.md` beyond a "none" entry if desired.
