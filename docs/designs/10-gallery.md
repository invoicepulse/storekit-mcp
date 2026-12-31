# 10 — Gallery (`gallery`)

[Design registry](README.md) · [Desktop preview](gallery/preview.webp)

These screenshots show the opening sections of the same disposable demo store at 1440 and 390 pixels. The demo puts the Merino Wool Beanie first and uses three merchant navigation links. The theme uses store data and the existing checkout controls.

| Page | Desktop | Phone |
| --- | --- | --- |
| Home | ![Gallery Home on desktop](gallery/home-desktop.webp) | ![Gallery Home on phone](gallery/home-phone.webp) |
| Collection | ![Gallery Collection on desktop](gallery/category-desktop.webp) | ![Gallery Collection on phone](gallery/category-phone.webp) |
| Product | ![Gallery Product on desktop](gallery/product-desktop.webp) | ![Gallery Product on phone](gallery/product-phone.webp) |

## Original design brief


- **Status** Implemented. The following notes describe the initial direction. See the screenshots above and [source](../../src/themes/gallery) for the finished layout.
- **Theme id:** `gallery` (folder `src/themes/gallery/`), appended to `DESIGNS` (`name: 'Gallery'`).
- **Direction:** daylight museum-white poster and print shop — crisp black thin-line frames with generous white mats, exhibition placard captions and numbered room/index typography.

## References to study (patterns only — copy nothing)

- **[The Poster Club](https://www.theposterclub.com/)** (`https://theposterclub.com/` redirects here) — study how art prints are presented on light gallery walls with consistent white framing/mats, clean typographic grid discipline and restrained captions that let print artwork dominate.
- **[PSTR Studio](https://www.pstrstudio.com/)** (`https://pstrstudio.com/` redirects here) — study punchy print-shop collection browsing, editorial artist/collection grouping and straightforward price/format clarity.
- Do not copy their posters/prints, artist names, artist bios, frame mockup photography, logos or layouts pixel-for-pixel. StoreKit demo products have their own existing images — Gallery never draws fake art posters or downloads reference prints.

## Look and tokens

Museum wall off-white (`#f4f4f1`), pure mat-board white (`#ffffff`), carbon black (`#141414`) frames and type, tiny international-red accent for exhibition numbers/links, strictly **square corners (`0rem`)**, no rounded pills, no soft shadows on resting cards.

```css
@theme {
  --color-brand: #141414;
  --color-brand-hover: #333333;
  --color-ink: #141414;
  --color-accent: #b3261e;
  --color-paper: #f4f4f1;
  --color-line: #dcdcd6;
  --color-surface: #ffffff;
  --color-muted: #4f4f4b;
  --color-faint: #62625c;
  --color-on-brand: #ffffff;
  --font-sans: 'Helvetica Neue', Helvetica, Arial, ui-sans-serif, system-ui, sans-serif;
  --font-serif: Georgia, 'Times New Roman', serif;
  --radius-md: 0rem;
  --radius-lg: 0rem;
}
:root {
  --page-max: 86rem; --page-pad-x: 1.5rem; --page-pad-y: 3rem;
  --focus-ring: #b3261e;
  --prose-measure: 48rem;
}
```
Note `--color-brand` `#141414` and `--color-ink` `#141414` mean buttons, text and frames all use carbon black — check that core checkout inputs/selects still have visible borders: `--color-line` `#dcdcd6` is fine for dividers, but add `.gallery-buy input, .gallery-buy select` explicit `border: 1px solid #141414` rules in `tokens.css` so form fields read as crisp framed boxes. `--color-faint` `#62625c` on `#f4f4f1` ≈ 5.4:1 (passes AA); keep it off any dark footer (use explicit `#d6d6d0` links there).

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** crisp museum directory bar on `--color-paper` with `1px solid #141414` bottom rule. Left: `model.logo` via `<StoreImage>` or bold neo-grotesk `model.storeName` (`font-bold tracking-[-0.03em] text-xl md:text-2xl`). Inline `<StoreNav>` (`class` + `disclosureClass`) with tight neo-grotesk links (`text-sm`, no pills — underline `2px` offset on hover, bold weight on active if control provides state; otherwise clean underline hover only). Right: `<StoreSearch>` (`class` styled as a sharp `1px solid #141414` bottom-border or full-box input with square search button — verify control root `class` prop replaces default classes, so pass a complete utility string or wrapper class per `CUSTOMIZING.md`!), `<StoreCartControl>` (`text-sm font-medium` underlined "Cart" style — keep its `data-cart-count-label` hook so count renders) and `<StoreAccountControl>` when enabled. Announcement (`model.announcement`) in flat black bar (`#141414` bg, `#ffffff` text — set `--focus-ring: #ffffff` or `#ff6b61` on `.gallery-announce` class so focus ring is visible on black!). On phone stack masthead row then clean `<StoreNav>` disclosure + full-width `<StoreSearch>` without crowding.
- **Catalog (`Catalog.astro`):**
  - **Exhibition title header:** `<CatalogTrail>` when `trail.length > 0` in tiny `text-xs uppercase tracking-[0.12em]` links separated by `/` (wrap long trails on phone). On top-level catalog (`trail.length === 0`) show `model.eyebrow` in `text-xs uppercase tracking-[0.18em] text-accent` when non-empty. `model.heading` in tight neo-grotesk `font-bold tracking-[-0.04em] text-4xl md:text-6xl leading-[1.02]` (`max-w-[18ch]` so long headings break into dramatic 2–3 line museum titles rather than spanning 86rem).
  - **Rooms / collection index (`model.categories.length > 0`):** typographic **index table** instead of image cards — full-width `<ul>` with `border-top: 1px solid #141414` and each `<li>` separated by `border-bottom: 1px solid var(--color-line)`. Inside each `<li>`, `<a href={cat.href}>` is a full-row flex grid (`display: grid; grid-template-columns: 3rem 1fr auto; align-items: center; padding-block: 0.85rem`): col 1 index numeral `01`, `02` (`String(i + 1).padStart(2, '0')`, `text-xs tabular-nums text-accent`); col 2 `cat.text` in `text-lg md:text-2xl font-medium tracking-[-0.02em]`; col 3 `→` arrow (`aria-hidden="true"`, `transition: transform 0.15s` nudging `translate-x-1` on hover, motion off with reduced motion). Hover row gets `#e9e9e4` background tint; `<a>` focus ring clearly visible across the whole row (focus outline on `<a>` itself, no `overflow-hidden` on `<li>`). Collapse into 2-column compact index only if `model.categories.length > 12`? Keep single column always — it scans like an exhibition floorplan and handles 0 (omit section) or 20 categories cleanly.
  - **Print wall grid:** `ProductGrid` `grid-cols-2 md:grid-cols-3 lg:grid-cols-3` (3 generous columns on desktop so each matted print is ~26rem wide; `lg:grid-cols-4` if you prefer denser poster wall — **choose 3 columns at `--page-max: 86rem` or 4 columns with `--page-max: 90rem`**; recommended: 3 columns at `--page-max: 80rem` for big museum scale). Card structure (`ProductCard`):
    - Outer `<li>`; `<a href={card.href}>` block with clean focus ring.
    - **Matted frame**: wrapper `div` with `background: #ffffff; border: 1px solid #141414; padding: 0.5rem` on phone and `padding: clamp(1rem, 2.2vw, 2rem)` on `md+` (use a `.gallery-mat` class in `tokens.css` with a `@media (min-width: 48rem)` rule — pure CSS, no inline arbitrary classes needed). Inside it render `<StoreImage image={card.image} class="w-full block" sizes="(min-width: 64rem) 25vw, (min-width: 48rem) 28vw, 42vw" />` — calculate `sizes` from actual inner width after mat padding (at 80rem max container / 3 cols ≈ 25rem card − 4rem mat ≈ 21rem ≈ 27vw at 1280px, ~22vw at 1440px — verify in dev). Never put `overflow-hidden` on `.gallery-mat` so image edges stay crisp and never clip.
    - **Museum wall placard** below frame (`pt-4`, no box): `card.name` in `text-base md:text-lg font-semibold tracking-[-0.015em] leading-snug` and `card.formattedPrice` below or beside in `text-sm text-muted tabular-nums`. For `!card.inStock`, a crisp outlined micro-tag (`border: 1px solid #141414; padding: 0.125rem 0.4rem; font-size: 0.6875rem; text-transform: uppercase; letter-spacing: 0.08em`) reading "Sold out".
    - Hover: frame gains gallery wall shadow `box-shadow: 0 24px 48px -24px rgb(0 0 0 / 0.25)` and border stays `#141414` — **do not scale the image** inside its mat (scaling breaks the physical mat illusion).
  - `<CatalogSort>` as minimal underlined text links with active one bold + bottom rule (no rounded buttons); `<CatalogPagination>` as thin-ruled square cells (`border: 1px solid var(--color-line)`, active page filled `#141414` with white text — keep control `aria-current`). Empty state: stark gallery plinth card with `1px solid #141414` frame and `role="status"`.
- **Product detail:** framed artwork on gallery wall + curator placard. Desktop `lg:grid-cols-12`: left `lg:col-span-7` gallery wall bay (`background: #ecece8; padding: clamp(1rem, 3vw, 3rem)` — flat neutral wall bay with generous breathing room around `<ProductGallery>`; `<ProductGallery>` renders its own main image + thumbnails — wrap with `.gallery-stage` rules in `tokens.css` giving main frame crisp border/mat feel without fighting thumbnail button borders; inspect `ProductGallery` DOM in dev first so your CSS enhances rather than obscures thumbnails or breaks its anchor links!). Pass `sizes="(min-width: 64rem) 46vw, 90vw"`. Right `lg:col-span-5`: `model.backHref` small uppercase link, `model.categories` tiny `text-xs uppercase tracking-[0.14em]` links, `h1` neo-grotesk `text-3xl md:text-5xl font-bold tracking-[-0.035em] leading-[1.05]`, `model.digitalDelivery` small outlined tag, price `text-2xl tabular-nums font-medium` with `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}` and `priceVaries` "from " span, `data-low-stock` in `text-accent` small uppercase label (`text-xs tracking-wider font-semibold`), `model.error` stark `2px solid #b3261e` bordered alert on `#fdf2f1` with `#7a1712` text, `<ProductPurchaseForm model={purchase} />` inside `.gallery-buy` (`tokens.css` styles square full-width `2.75rem+` buttons: solid `#141414` for primary, `1px solid #141414` white background for secondary — never rounded!). `model.descriptionHtml` placed below the 12-col grid in a wide curatorial-note column (`max-width: var(--prose-measure)`, `.markdown-content`, tight neo-grotesk headings or clean serif accents). Related section `border-t border-[#141414] pt-8 mt-20` with small uppercase label and `ProductCard` `headingLevel="h3"` (keep same matted frame treatment on related cards for visual consistency!).
- **Content page & Footer:** `ContentPage` follows `default/ContentPage.astro` exact `markdown-content` / `data-page-layout` / `style={model.layoutStyle}` structure with crisp square geometry. Footer museum directory on `--color-paper` with thick `2px solid #141414` top border and black ink text (simpler and brighter than a dark footer — fits daylight museum aesthetic and keeps focus rings easy), or solid `#141414` black footer with white links + `--focus-ring: #ff6b61` — either is fine if contrast checked.

## How it differs from shipped `studio` and every other design

Existing `studio` is **near-black dark gallery** led by large edge-to-edge imagery. Gallery (`10`) is the **opposite lighting key: bright museum daylight (`#f4f4f1` wall, white mat boards, thin black frames, `0` radius), numbered exhibition index rows, wall placard typography and red micro-accents** — quiet archival framing vs `studio`'s moody near-black presentation, and typographic index rows vs Stillwell's italic serif magazine warmth.

## Edge cases & specific checks

- **Portrait vs landscape demo images inside mats:** `<StoreImage>` owns aspect hint — do not add your own conflicting `aspect-square` on the `<img>` or you cause layout shift or cropped art. Keep mats uniform by letting `StoreImage`'s intrinsic aspect ratio rule, or set a uniform well background behind image if desired (wrap `StoreImage` in a fixed-aspect container **only if** `StoreImage` `object-fit` behaviour supports it cleanly — check `StoreImage.astro` props first; default is preserve natural aspect to avoid crop). Verify mixed orientations in demo catalog look like a curated salon hang rather than broken cards.
- **Frame border weight at scale:** on 4-col or 2-col grids `1px solid #141414` frames repeated 30 times can feel busy — test full 30-product demo and adjust mat hairline to `#141414` for outer frame only with `gap-6` breathing space (never thicker than `1px` on card frames).
- **Focus contrast on white-on-black announcement:** black announcement bar with default dark `--focus-ring: #b3261e` is ~2.4:1 on black — explicitly override `--focus-ring: #ffffff` inside `.gallery-announce` and `.gallery-dark-footer` so keyboard focus is unmistakable.

## Assets and provenance

**No bundled raster images or external fonts.** Frame mats, gallery wall bays and rules are pure CSS. Never download poster art from The Poster Club or PSTR Studio — all artwork comes from the store's own product models via `<StoreImage>` / `<ProductGallery>`. Zero rows needed in `docs/designs/assets.md`.
