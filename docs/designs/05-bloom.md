# 05 — Bloom (`bloom`)

[Design registry](README.md) · [Desktop preview](bloom/preview.webp)

These screenshots show the opening sections of the same disposable demo store at 1440 and 390 pixels. The demo puts the Merino Wool Beanie first and uses three merchant navigation links. The theme uses store data and the existing checkout controls.

| Page | Desktop | Phone |
| --- | --- | --- |
| Home | ![Bloom Home on desktop](bloom/home-desktop.webp) | ![Bloom Home on phone](bloom/home-phone.webp) |
| Collection | ![Bloom Collection on desktop](bloom/category-desktop.webp) | ![Bloom Collection on phone](bloom/category-phone.webp) |
| Product | ![Bloom Product on desktop](bloom/product-desktop.webp) | ![Bloom Product on phone](bloom/product-phone.webp) |

## Original design brief


- **Status** Implemented. The following notes describe the initial direction. See the screenshots above and [source](../../src/themes/bloom) for the finished layout.
- **Theme id:** `bloom` (folder `src/themes/bloom/`), appended to `DESIGNS` (`name: 'Bloom'`).
- **Direction:** luminous botanical wellness — misty sage-tinted light, petal accents, generous breathing room and soft "morning glow" radial light washes made purely in CSS.

## References to study (patterns only — copy nothing)

- **[Shopify Sense](https://themes.shopify.com/themes/sense)** ([Sense preset](https://themes.shopify.com/themes/sense/presets/sense); canonical `/themes/sense` returns 200 to browser UAs) — study calm skincare/wellness whitespace, gentle rounded geometry, clean benefit-free product hierarchy and soft tinted background alternation between sections.
- **[Cornerstone — Glow preset](https://themes.shopify.com/themes/cornerstone/presets/glow)** (verified HTTP 200) — study luminous beauty/self-care colour warmth, glowy light accents and how soft gradients frame product photography without cluttering it.
- Do not copy Sense or Cornerstone theme code, Shopify color schemes, gradients token-for-token, photography or ingredient claims. Bloom never invents skincare claims ("dermatologist tested", "clinically proven", "vegan") for merchants' products.

## Look and tokens

Porcelain-sage canvas with soft botanical radial light blooms (`radial-gradient` washes at section level), deep eucalyptus brand buttons, petal-rose link accent, large soft radii, clean humanist sans with delicate serif sub-accents.

```css
@theme {
  --color-brand: #2f5d50;
  --color-brand-hover: #22483e;
  --color-ink: #1d2b26;
  --color-accent: #a43e56;
  --color-paper: #f5f8f5;
  --color-line: #d9e4dc;
  --color-surface: #ffffff;
  --color-muted: #45564e;
  --color-faint: #56665e;
  --color-on-brand: #f7fcf9;
  --font-sans: 'Avenir Next', 'Segoe UI', ui-sans-serif, system-ui, sans-serif;
  --font-serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  --radius-md: 1rem;
  --radius-lg: 1.75rem;
}
:root {
  --page-max: 78rem; --page-pad-x: 1.25rem; --page-pad-y: 3rem;
  --focus-ring: #a43e56;
}
```
Contrast notes: `#2f5d50` with `#f7fcf9` ≈ 7.4:1; `--color-accent` `#a43e56` on `#f5f8f5` ≈ 5.8:1 and on `#ffffff` ≈ 6.1:1. Never put `--color-muted` text over darker decorative radial stops — keep radial washes very pale (`#e7f1ea` to `#f5f8f5` max saturation) so all text sits on ≥ 92% lightness backgrounds.

### Signature CSS light wash (in `tokens.css`, `.bloom-aura` only — zero images)

Use layered `radial-gradient(ellipse 50% 60% at 18% 20%, rgb(214 236 222 / 0.75), transparent 70%), radial-gradient(ellipse 45% 55% at 88% 12%, rgb(250 224 230 / 0.65), transparent 70%)` over `var(--color-paper)`. Apply `--focus-ring` consistently — never remove focus outlines inside gradient sections.

## Pages and layout (existing models only)

- **Header (`StorefrontShellModel`):** airy porcelain header on solid `--color-paper` with a hairline `border-b` of `--color-line` and extra vertical breathing room (`py-5`). Centered or left wordmark in clean tracked sans (or `model.logo` via `<StoreImage>`); `<StoreNav>` (`class` + `disclosureClass`) with rounded-full hover wash (`hover:bg-[#e6f0e9]`); `<StoreSearch>` rounded-full input (`border: 1px solid var(--color-line)`, `background: var(--color-surface)`) given real width on desktop (`w-44 xl:w-56`) and a full-width row on phone; `<StoreCartControl>` and `<StoreAccountControl>` styled as soft mint-tinted circular/pill buttons with generous 44px tap target. Announcement bar in soft petal `#f8e7ec` with deep plum text `#5e1e2f` (≥ 7:1). Header stays opaque and non-overlapping on checkout/cart/Admin login.
- **Catalog (`Catalog.astro`):**
  - **Serene intro band** (`.bloom-aura` rounded-3xl container inset inside page padding — not full-bleed heavy photo hero): `model.eyebrow` as small uppercase eucalyptus label (`text-xs tracking-[0.2em] text-brand` when non-empty), `model.heading` in light-weight large sans or serif mix (`font-serif text-4xl md:text-6xl font-normal tracking-tight`), `<CatalogTrail>` rendered above heading when `trail.length > 0` (compact muted links). Keep band compact on phone (`py-8`) so products appear within first screen or just below.
  - **Category links (`model.categories.length > 0`):** soft capsules in `--color-surface` with `1px solid var(--color-line)` and a tiny original **abstract 4-petal line SVG** (`aria-hidden="true"`, same generic petal outline on every pill — do not pretend to draw specific product types) beside `cat.text`; hover border `--color-brand`. Wrap on phone (`flex flex-wrap`), never scroll-clip.
  - **Product grid:** airy `grid-cols-2 lg:grid-cols-3` (3 generous columns instead of cramped 4 — `--page-max: 78rem` keeps 3 cards ~350px wide, matching `StoreImage` default sizing well; pass `sizes="(min-width: 64rem) 30vw, (min-width: 40rem) 44vw, 44vw"`). Cards sit on invisible chrome: soft `--color-surface` rounded tile with `padding: 0.75rem` around image and `p-3` text block below inside card, or borderless clean card with rounded image frame on a `#edf3ee` well and hover `box-shadow: 0 14px 30px -18px rgb(47 93 80 / 0.25)` transition (`0.2s ease`, disabled under `prefers-reduced-motion`). Product name in `text-base font-medium text-ink`, price in `text-sm md:text-base text-muted` tabular (`formattedPrice`), `!card.inStock` soft pill (`bg-[#eef1ef] text-[#4d5b54] border border-[#c9d5cd]` — check contrast ~6:1) reading "Sold out". Do not fade whole card below opacity 1.
  - `<CatalogSort>` in understated pill links (current = filled mint `#e3f0e7` + `text-brand` + underline/border indicator); `<CatalogPagination>` as spacious circular/pill buttons with ≥ 40px touch area. Empty catalog: centered `.bloom-aura` panel with `role="status"` and gentle serif message.
- **Product detail:** calm gallery + ritual-like purchase rhythm without inventing rituals. Left: `<ProductGallery>` inside `.bloom-aura` rounded large frame (`sizes="(min-width: 64rem) 52vw, 100vw"`). Right: `model.categories` in small eucalyptus uppercase links, `h1` serif `text-3xl md:text-5xl font-normal leading-tight`, price with `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}`, `priceVaries` "from " span in clean `text-2xl text-ink`, `data-low-stock` in warm petal/plum `#8c2f44` with leaf-dot accent, `model.error` styled soft blush alert (`#fbe9ed` bg, `#6e1d31` text — verify contrast), `model.digitalDelivery` soft mint pill, `<ProductPurchaseForm model={purchase} />` inside `.bloom-buy` wrapper — in `tokens.css` target its submit buttons/inputs/selects so primary button is full-width rounded-full `background: var(--color-brand); color: var(--color-on-brand)` min-height `3.25rem`, secondary Buy now button stays clearly visible (never `display: none` on Buy now — `showBuyNow` decides visibility!), radios/fields get soft borders and focus ring. Inspect actual form classes in dev and style via wrapper descendant selectors; never rebuild form. `model.descriptionHtml` below in `.markdown-content` with `--prose-measure: 42rem` and airy `--prose-leading: 1.85`. Related row `headingLevel="h3"` in 2-col phone / 3-col desktop.
- **Content page & Footer:** `ContentPage` follows `default/ContentPage.astro` exact article markers and `model.layoutStyle`. Footer on very pale eucalyptus `#eaf2ec` with deep ink text and clean `model.footerLinks` columns (avoid dark botanical footers unless `--focus-ring` is overridden to `#ffd6e0` and link contrast is verified).

## How it differs from shipped designs and the other briefs

`corner` is bright white + green with a sidebar and compact cards; Pantry is warm paprika/food appetising; Stillwell is high-contrast editorial serif on linen. Bloom is **cool botanical mist + petal pink light washes, oversized softness (1–1.75rem radii), 3-up spacious breathing room and fine sans/serif wellness restraint**.

## Edge cases & specific checks

- **Softness trap:** pastel wellness themes fail contrast easily — programmatically spot-check `muted`/`faint` (`#45564e` / `#56665e`) on both `--color-paper` (`#f5f8f5`) and `.bloom-aura` lightest area (`#ffffff`) and confirm ≥ 4.5:1. Also check checkout page buttons (`--color-brand` on `--color-on-brand`) and form input borders (`--color-line` may be light, inputs need visible border or background contrast of 3:1 against page — check core input CSS in `src/styles` in dev and ensure inputs are visible!).
- **Product without description (`descriptionHtml === null`):** don't render an empty prose card or big blank well below the form — conditional render already guards it.
- **Single variant vs many variants / extras:** rounded-full radio pills inside `.bloom-buy` must wrap (`flex-wrap`) rather than overflow 360px screens.

## Assets and provenance

**No bundled raster images or external fonts.** Light blooms are pure CSS `radial-gradient` in `tokens.css`; petal icon is one small original inline SVG. Product photography only from model images via `<StoreImage>` / `<ProductGallery>`. Zero rows needed in `docs/designs/assets.md`.
