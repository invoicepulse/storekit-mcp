# 09 — Paperhouse (`paperhouse`)

[Design registry](README.md) · [Desktop preview](paperhouse/preview.webp)

These screenshots show the opening sections of the same disposable demo store at 1440 and 390 pixels. The demo puts the Merino Wool Beanie first and uses three merchant navigation links. The theme uses store data and the existing checkout controls.

| Page | Desktop | Phone |
| --- | --- | --- |
| Home | ![Paperhouse Home on desktop](paperhouse/home-desktop.webp) | ![Paperhouse Home on phone](paperhouse/home-phone.webp) |
| Collection | ![Paperhouse Collection on desktop](paperhouse/category-desktop.webp) | ![Paperhouse Collection on phone](paperhouse/category-phone.webp) |
| Product | ![Paperhouse Product on desktop](paperhouse/product-desktop.webp) | ![Paperhouse Product on phone](paperhouse/product-phone.webp) |

## Original design brief


- **Status** Implemented. The following notes describe the initial direction. See the screenshots above and [source](../../src/themes/paperhouse) for the finished layout.
- **Theme id:** `paperhouse` (folder `src/themes/paperhouse/`), appended to `DESIGNS` (`name: 'Paperhouse'`).
- **Direction:** tactile stationery, paper goods and leather craft — deckle-warm paper stock, fine ledger rules, book serif with small-caps-style labels and warm cognac accents.

## References to study (patterns only — copy nothing)

- **[Papier](https://www.papier.com/)** — study how paper goods are framed like physical sheets on clean stock, how category browsing uses refined typographic tabs, and how classic book serif meets light modern shopping chrome.
- **[Galen Leather](https://www.galenleather.com/)** — study craft-material warmth, heritage leather/cognac tones, detailed product page framing where texture and close-up gallery photography take centre stage, and straightforward artisan purchase panels.
- Do not copy Papier's illustrations/monograms, Galen Leather's photography, logo, prose or product descriptions. All paper/ledger/stitch effects below are pure CSS lines and borders, never imitations of their branding.

## Look and tokens

Uncoated cotton paper background, bright card-stock surfaces, warm letterpress brown-black ink, saddle cognac buttons and burnt sienna link accents, crisp near-zero radii and double hairline rules like fine stationery packaging.

```css
@theme {
  --color-brand: #7c4a21;
  --color-brand-hover: #5f3716;
  --color-ink: #2b231b;
  --color-accent: #8c3624;
  --color-paper: #f7f3eb;
  --color-line: #ddd3c1;
  --color-surface: #fdfbf7;
  --color-muted: #5a4d40;
  --color-faint: #6c5e4f;
  --color-on-brand: #fffaf1;
  --font-sans: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --font-serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif;
  --radius-md: 0.125rem;
  --radius-lg: 0.25rem;
}
:root {
  --page-max: 76rem; --page-pad-x: 1.5rem; --page-pad-y: 3.25rem;
  --focus-ring: #7c4a21;
  --prose-measure: 44rem;
  --prose-leading: 1.8;
}
```
Contrast checks: `--color-brand` `#7c4a21` with `--color-on-brand` `#fffaf1` ≈ 7.4:1; `--color-accent` `#8c3624` on `#f7f3eb` ≈ 7:1; `--color-faint` `#6c5e4f` on `#fdfbf7` ≈ 5.8:1. Keep focus ring `--focus-ring` visible with sufficient gap (`outline-offset` comes from core CSS — do not override focus outline to `0` anywhere, and do not put `overflow: hidden` around nav link `<li>`s).

### Pure-CSS paper details (in `tokens.css`, `.paperhouse-*` selectors only)

- `.paperhouse-rule-double`: `border-top: 3px double var(--color-line)` (or `border-top: 1px solid var(--color-line)` with a `box-shadow` offset line on non-interactive `div` separators) — classic letterpress double rule under headings.
- `.paperhouse-sheet`: `background: var(--color-surface); border: 1px solid var(--color-line); box-shadow: 0 1px 0 rgb(43 35 27 / 0.04);` — crisp flat card stock, never blurry SaaS drop shadows.
- `.paperhouse-stitch` (around purchase panel): inner non-interactive wrapper with `border: 1px dashed #c7b398; padding: 1rem` inside `.paperhouse-sheet` with `padding: 1.25rem` — evokes saddle stitching on leather without any image asset. Never place dashed border directly on `<form>` focus outlines in a way that confuses focus; dashed border sits on outer wrapper `div` only.

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** letterpress masthead on `--color-paper`. Top line: `model.announcement` in small italic serif (`font-serif italic text-sm`) between double hairline rules when set (`<a>` with underline if `href`). Main masthead: centered or left-aligned serif wordmark `model.storeName` (`font-serif text-3xl tracking-tight`) or `model.logo` via `<StoreImage>`, flanked on desktop by `<StoreNav>` (`class` + `disclosureClass`) in small-caps-styled labels (`text-xs font-semibold uppercase tracking-[0.14em]`) and on the right `<StoreSearch>` (clean bottom-bordered underline input style via wrapper class `.paperhouse-search`, `w-36 xl:w-44`, full-width on phone row), `<StoreCartControl>` and `<StoreAccountControl>` styled with fine cognac/ink text links + hairline border (ensure `<StoreCartControl>` hooks `data-cart-open` and `data-cart-count-label` untouched and tap target ≥ 40px height — style its root `class` and inner via wrapper selectors). If links crowd, switch to mobile disclosure using same room-check approach as `default/Header.astro`.
- **Catalog (`Catalog.astro`):**
  - **Drawer-index category strip (`model.categories.length > 0`):** categories styled as **ruled ledger tabs** — a row of links separated by fine vertical hairlines (`border-left: 1px solid var(--color-line)` on tabs after first, or simple `border-bottom` double rule under the whole strip), `text-xs uppercase tracking-[0.14em]`, each padded `px-3 py-3` for tap comfort. Wrap on phone (`flex flex-wrap`) with clean row rules, never horizontally scroll-clipped. Omit strip when empty.
  - **Heading block:** `<CatalogTrail>` (when `trail.length > 0`) in small tracked sans above `h1`; `model.eyebrow` as small tracked uppercase cognac label on top-level catalog (only when non-empty); `model.heading` in book serif `font-serif text-4xl md:text-5xl tracking-[-0.02em]` followed by `.paperhouse-rule-double` divider spanning container width.
  - **Product grid:** `grid-cols-2 lg:grid-cols-3` (`--page-max: 76rem` → generous ~23rem cards on desktop, 2 columns on phone). Each card is a **paper folio sheet** (`.paperhouse-sheet` with `p-3 md:p-5` padding): inside, product image `<StoreImage>` framed like a mounted print with white mat padding (`background: #ffffff; padding: 0.5rem md:0.75rem; border: 1px solid var(--color-line)` on wrapper div around `StoreImage`; pass `sizes` for inner image width `(min-width: 64rem) 26vw, (min-width: 40rem) 40vw, 40vw`). Below image: thin hairline rule, `h2`/`h3` `card.name` in `font-serif text-lg md:text-xl` (hover underline in cognac with `text-underline-offset-4`), bottom row `card.formattedPrice` in crisp sans `text-sm font-medium tabular-nums` and `!card.inStock` small bordered label (`border border-[#8c3624] text-[#8c3624] px-1.5 py-0.5 text-[11px] uppercase tracking-wider` — "Sold out" high contrast). Subtle hover: card border darkens to `#c2b299` and card lifts `translateY(-2px)` (motion off under reduced motion).
  - Sort/pagination: `<CatalogSort>` as letterpress-style small-caps links separated by middots/borders with current option underlined; `<CatalogPagination>` as squared numbered folio tabs with `border` on current page (keep control's own `aria-current="page"`). Empty catalog: double-ruled folio card with `role="status"`.
- **Product detail:** fine-binding gallery + artisan folio buy panel. Top: `model.backHref` back link in small tracked uppercase (`←` arrow `aria-hidden="true"`). Desktop `lg:grid-cols-12` gap `3rem`: left `lg:col-span-7` `<ProductGallery>` mounted inside a generous museum mat wrapper (`background: #ffffff; border: 1px solid var(--color-line); padding: clamp(0.75rem, 2vw, 2rem)` — pass `sizes="(min-width: 64rem) 48vw, 92vw"` reflecting inner photo width!). Right `lg:col-span-5`: `model.categories` small tracked cognac links separated by `/`, `h1` book serif `text-3xl md:text-5xl leading-tight`, price row `text-2xl tabular-nums` with `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}` and `priceVaries` "from " span, `data-low-stock` in burnt sienna italic serif note (`text-[#8c3624]` — ≥ 7:1 on paper), `model.error` in thin double-bordered alert (`border: 1px solid #8c3624; background: #fbf0ec; color: #6e2819`), `model.digitalDelivery` small tracked tag when true, then `.paperhouse-stitch` wrapper around `<ProductPurchaseForm model={purchase} />` inside `.paperhouse-buy` (in `tokens.css` style descendant buttons with cognac solid `--color-brand` fill and cream label for primary, hairline cognac border + transparent bg for secondary Buy now, squared inputs/selects with 1px `#b8a88f` borders for ≥3:1 input boundary contrast). Below the grid: `model.descriptionHtml` inside `.markdown-content` on a centered folio column (`margin-inline: auto; max-width: var(--prose-measure)`) with bookish serif headings and hairline `h2` top rules. Related section separated by `.paperhouse-rule-double` with small-caps heading and `ProductCard` `headingLevel="h3"`.
- **Content page & Footer:** `ContentPage.astro` copied from `default` (`<article class="markdown-content" data-page-layout={model.layout} style={model.layoutStyle}>`) — book serif prose with generous leading and double-rule `h2` styles in `tokens.css` scoped under `.markdown-content` only where it won't fight merchant preset alignment (`model.layoutStyle` inline styles win — never override with `!important`). Footer warm dark espresso `#2b231b` with cream text `#f7f3eb` (`--focus-ring: #f2c57c` on footer class so focus ring is bright gold on dark!), small-caps `footerLinks` columns, hairline `#4b3f34` dividers.

## How it differs from shipped designs and Stillwell

Stillwell is photographic magazine editorial with olive panels and big hero images; `default` is simple warm-paper shop with thin lines. Paperhouse is **stationery/leather craft materiality: near-square 2px corners, book serif + micro small-caps labels, matted folio product mounts on white paper inside ruled cards, stitched-leather buy wrapper and ledger-tab categories** — tactile paper/craft rather than magazine photography.

## Edge cases & specific checks

- **Mat padding on phone:** at 360px, `p-3` card + `p-1` mat + `1px` borders shouldn't shrink product art to < 140px wide. Compute inner image width: use `p-2.5` card and `p-1` mat on `<640px` via Tailwind responsive classes or `.paperhouse-sheet` media query in `tokens.css`, and set `sizes` accordingly (~42vw phone, ~26vw desktop).
- **Focus ring clipping:** matted frames use `padding` and plain borders — do not put `overflow: hidden` on the outer `<a>` wrapping the card text/link, or focus ring gets clipped square edges. If inner image crop needs `overflow-hidden`, apply it on a child div around `StoreImage` only.
- **Long small-caps labels:** `letter-spacing: 0.14em` + uppercase on long category names at 360px can overflow — add `overflow-wrap: anywhere` or normal word wrap on `.paperhouse-tab` links and test a 28-character category name.

## Assets and provenance

**No bundled raster images or external fonts.** Ledger rules, matted frames and stitched wrappers are pure CSS borders/padding/shadows. Product photography only from model props via `<StoreImage>` / `<ProductGallery>`. Nothing needed in `docs/designs/assets.md`.
