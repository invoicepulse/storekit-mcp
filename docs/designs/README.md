# Numbered design registry and shared rules (Task 12)

Task 12 builds a family of original storefront designs on top of StoreKit MCP. This file is the canonical registry, build order and shared workflow, quality and licensing contract. `AGENTS.md` (Task 12) and `docs/brief.md` (Decisions) point here.

## Registry

Registry numbers are **planning labels only**. Never use them in theme `id`s, folder names, URLs or class prefixes.

| No. | Design | Theme `id` (when built) | Direction in one line | Shopping / visual references (study only) | Approval status | Brief |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | **Stillwell** | `stillwell` | Warm photo-led editorial: italic serif accents, magazine hero, calm heritage neutrals | [Shopify Prestige](https://themes.shopify.com/themes/prestige) | **Implemented** | [01-stillwell.md](01-stillwell.md) |
| 02 | **Tutti** | `tutti` | Bold colour blocking, oversized collection index, playful original illustrations | [BAGGU](https://www.baggu.com/), [WooCommerce Purple](https://woocommerce.com/products/purple/) | **Approved — second, after Stillwell merges** | [02-tutti.md](02-tutti.md) |
| 04 | **Pantry** | `pantry` | Warm appetising table-to-shelf shop: generous food/craft photography, rounded tiles, clear buying cues | [Shopify Crave](https://themes.shopify.com/themes/crave), [East Fork](https://www.eastfork.com/) | Queued | [04-pantry.md](04-pantry.md) |
| 05 | **Bloom** | `bloom` | Luminous botanical wellness: airy pastel-tinted surfaces, soft glow accents, calm routine-led pacing | [Shopify Sense](https://themes.shopify.com/themes/sense), [Cornerstone Glow preset](https://themes.shopify.com/themes/cornerstone/presets/glow) | Queued | [05-bloom.md](05-bloom.md) |
| 06 | **Terrain** | `terrain` | Rugged outdoor utility: high-contrast stone/olive/charcoal, signal accent, spec-clear purchase stage | [Patagonia](https://www.patagonia.com/), [Concept Extreme preset](https://themes.shopify.com/themes/concept/presets/extreme) | Queued | [06-terrain.md](06-terrain.md) |
| 09 | **Paperhouse** | `paperhouse` | Tactile stationery and leather craft: deckle-warm paper, fine ledger rules, book serif, cognac accents | [Papier](https://www.papier.com/), [Galen Leather](https://www.galenleather.com/) | Queued | [09-paperhouse.md](09-paperhouse.md) |
| 10 | **Gallery** | `gallery` | Bright museum-white print shop: matted thin black frames, exhibition index type, salon-like hanging space | [The Poster Club](https://www.theposterclub.com/), [PSTR Studio](https://www.pstrstudio.com/) | Queued | [10-gallery.md](10-gallery.md) |
| 11 | **Singular** | `singular` | Spotlight stage for one hero product or a tiny curated catalog: dramatic scale, radial light pool, minimal chrome | [Shopify Spotlight](https://themes.shopify.com/themes/spotlight) | Queued | [11-singular.md](11-singular.md) |

**Skipped numbers:** `03`, `07`, `08` and `12` were skipped. Do not write briefs for them, create themes for them or reuse their numbers for any future design. New additions, if the maintainer asks for any beyond this table, take a fresh unused number agreed with the maintainer and are added to this table and `AGENTS.md`.

### Build order

Finish 01, then 02, then 04, 05, 06, 09, 10 and 11. Each chat owns one design. Keep queued designs out of src/themes until their turn because every folder is automatically included in builds.

### IDs, filenames and existing designs

- Theme `id` = the lowercase slug in the table (`stillwell`, `tutti`, …). It must match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` (max 40 chars), start with a letter, and equal the folder `src/themes/<id>/` and the entry added to `DESIGNS` in `src/features/design/designs.ts`.
- `preview.svg` in the theme folder is 320 × 200 and shows in Admin → Settings → Design. Give each `Design` entry an accurate one-sentence `name` and `description` for a shop owner (look + which shops it suits), in the style of existing entries.
- **Never rename or remove** `default`, `studio`, `market`, `corner`, `runway`, `lab`, never change `theme.config.json` away from `default` (a store's build-time fallback when no design is saved), and never touch merchant data, prices, product ids or `public/demo-products/` seeds. `stillwell` is already reserved in `RESERVED_THEME_IDS` in `scripts/themes.mjs`; that list protects shipped project ids from merchant custom copies and is not where you register a theme.

## Remote-only, single-checkout workflow

Task 12 is built **remotely in the single existing remote checkout only**. This overrides the generic "Build in your own worktree" bullet for Task 12.

- One remote checkout, one branch at a time, one design in implementation at a time. No local clones, no `git worktree`, no parallel theme subagents each opening their own checkout, no parallel branches editing `DESIGNS` or `THIRD_PARTY_NOTICES.md` at once.
- **01 Stillwell** finishes on its existing branch `task/12-stillwell`, passes review and checks, and merges to `main` via PR.
- **02 Tutti** starts only after Stillwell merges: in the **same** remote checkout, `git fetch origin`, switch to a clean `task/12-tutti` cut from `origin/main`, and build Tutti. Never stack Tutti on an unmerged Stillwell branch without saying so explicitly in the PR.
- Keep disk use small: defer dependency installation until implementation, reuse the checkout's existing `node_modules` if valid (`npm ci` only when missing/mismatched), and never run `npm run dev` and a build/`npm run verify` in the same checkout simultaneously (dev's package cache gets cleared by builds/tests — stop dev first, run checks, then restart dev).
- Put logs, temporary screenshots and scripts in `/tmp/task-12/work/`. Delete only `/tmp/task-12/work/` and stop servers you started when done.
- Subagents, when used for review or bounded non-checkout work, must follow `AGENTS.md` exactly: `providerInstanceId: "codex_fireworks_nexus"`, `model: "accounts/fireworks/models/kimi-k3p2-flash"`, `options.reasoningEffort: "max"` (Fireworks' highest setting). Never substitute another provider/model. Give every background job/subagent a 10-minute limit. Respect the orchestrator's no-delegation instruction when working under a delegated brief that forbids subagents.
- Never push `refs/t3/*`, never commit `.env*`, tokens or keys, and keep commit authorship free of personal emails (use the repo's existing noreply identity already configured).

## Shared engineering workflow (every design)

1. **Study before drawing:**
   - Read `CUSTOMIZING.md` (the contract), `docs/codebase.md`, and `docs/adr/0001-every-build-carries-all-designs.md`.
   - Read `src/features/storefront/models.ts` for exact fields. Key shapes:
     - `StorefrontLink`: `{ text, href }` (it is `.text`, **not** `.label`).
     - `StorefrontShellModel`: `storeName`, `logo` (`StorefrontImage | null`), `announcement` (`{ text, href } | null`), `headerLinks`, `footerLinks`, `search`, `cart` (`{ enabled, href }`), `account` (`{ enabled, href }`).
     - `CatalogPageModel`: `eyebrow`, `heading`, `trail` (`StorefrontLink[]`, empty on `/` and `/products`, non-empty on category pages), `categories` (`StorefrontLink[]` — top-level categories on catalog, **children** of current category on a category page), `products` (`ProductCardModel[]` — note `products`, not `cards`, on `Catalog.astro`), `sort`, `pagination`.
     - `ProductCardModel`: `id` (`prod_` public id), `name`, `href`, `image` (resolved `StorefrontImage`), `formattedPrice`, `inStock` (boolean). `ProductGrid` receives `{ cards: ProductCardModel[] }`.
     - `ProductDetailModel` + `ProductPurchaseModel`: `model` has `name`, `descriptionHtml` (already-rendered sanitized HTML — render with `set:html`, never raw `description` Markdown), `formattedPrice`, `priceCents`, `currency`, `priceVaries`, `soldOut`, `lowStock`, `digitalDelivery`, `categories`, `images`, `heroImage`, `related`, `backHref`, `error`. `purchase` has `soldOut`, `showAddToCart`, `showBuyNow`, `variantLabel`, `variants`, `extras` — never compute stock or button visibility yourself.
     - `ContentPageModel`: `{ title, html, layout, layoutStyle }` passed as `model`. Follow `src/themes/default/ContentPage.astro` (`<article class="markdown-content" data-page-layout={model.layout} style={model.layoutStyle}>` with `<h1>{model.title}</h1>` and `<Fragment set:html={model.html} />`). Never parse, escape or re-sanitize `html`.
   - Read `src/themes/default/` in full and at least two contrasting themes (`runway` for full-bleed photo/type scale, `corner` for sidebar/controls styling, `studio` for near-black presentation) to copy proven Astro and control wiring patterns — then design **new markup**, not a recoloured `default`.
2. **Files you may create/change for a design:**
   - `src/themes/<id>/` containing all nine required files: `Header.astro`, `Footer.astro`, `ProductCard.astro`, `ProductGrid.astro`, `Catalog.astro`, `ProductDetail.astro`, `ContentPage.astro`, `tokens.css`, `preview.svg`. Small theme-local helpers/subcomponents (`.astro` or `.ts` like `runway/poster.ts`) are allowed inside `src/themes/<id>/` if they pass `npm run theme:check` (no request context, no DB/storage, no server bindings).
   - One entry in `DESIGNS` in `src/features/design/designs.ts` (do not reorder existing entries unless agreed; appending new designs keeps existing merchant settings/Admin expectations undisturbed).
   - Theme font files under `src/themes/<id>/fonts/` if self-hosting OFL fonts, plus `fonts/OFL.txt` and a `THIRD_PARTY_NOTICES.md` entry.
   - Provenance rows in `docs/designs/assets.md` and status/notes in `AGENTS.md`.
   - **Never edit:** `src/features/**` (except appending to `DESIGNS` in `src/features/design/designs.ts`), `src/layouts/Layout.astro`, `src/styles/**` (especially generated `src/styles/themes/*` and `overrides.css`), `src/pages/**`, migrations, seeds, MCP code, `theme.config.json`.

## Strict existing settings and models only

Every design must look complete for **any** merchant on StoreKit MCP without new configuration:

- **No new settings of any kind:** no customizer options, theme settings JSON, store settings columns, `theme.config.json` additions, Admin toggles, env vars, feature flags or per-design routes. Runtime choice stays **Admin → Settings → Design** (or MCP `update_store_settings` / `?design=<id>` in `npm run dev`).
- **No fake merchant content:** never hardcode demo product names/ids/prices, hardcoded category slugs (`/category/shoes`), fake discount codes ("50% off"), fake shipping promises ("Free shipping worldwide"), fake review ratings/counts, fake material claims, or countdown timers. Render merchant copy from `model.heading`, `model.eyebrow`, `model.categories`, `card.*`, `model.*` and `shell.*` only. Generic navigation labels ("Shop all", "Browse collections", "Featured pieces") and layout numerals (`01`, `02` index numbers on loops) are fine.
- **Collections from `model.categories`:** categories arrive as links `{ text, href }` with **no category image**. Do not invent category image URLs. For illustrated collection cards (Tutti) use original geometric SVG artwork driven deterministically by loop index (not tied to a specific slug), and for photo tiles reuse `StoreImage` with `model.products[i].image` only when a product exists — always guard array bounds and hide image blocks gracefully when `products` or `categories` is empty.
- **Hero / editorial sections on `Catalog.astro`:** `Catalog.astro` renders `/`, `/products`, search (`/search` uses catalog/grid components per `Layout`/pages — check `src/pages` only to read which props render, never edit them) and category pages. You may branch layout on `model.trail.length === 0` (top-level catalog: `model.eyebrow` + hero treatment) vs `model.trail.length > 0` (category page: `<CatalogTrail>` required + `model.heading`). Keep sort and pagination present and reachable on all catalog views where models supply them; do not strip pagination or sort on page 1.
- **Empty and sparse data:** if `model.products` is empty, render a styled `<div role="status">` empty state (not a blank hero grid and not broken image frames) and still render navigation/search/header/footer. Never read array items `products[0]` without optional chaining or guards — `npm run test:storefront-contract` and sparse states will exercise 0, 1 and few products.

## Contract non-negotiables (summary — `CUSTOMIZING.md` governs)

- **Controls to compose, never reimplement:**
  - `<StoreImage image={...} class="..." sizes="..." />` for every product image. Pass `sizes` when tiles are much wider/narrower than 352px. Do not copy its markup or build image URLs from keys.
  - Shell: `<StoreNav>` (pass both `class` and `disclosureClass` — it intentionally renders links twice, inline and mobile disclosure; do not deduplicate), `<StoreSearch>`, `<StoreCartControl>` (`data-cart-open`, `data-cart-count-label` hooks), `<StoreAccountControl>` (guard with `model.account.enabled`). Honour `model.cart.enabled` and `model.search` as existing themes do.
  - Catalog: `<CatalogTrail>` when `model.trail.length > 0`, `<CatalogSort>` (its links encode direction flip and drop `page`), `<CatalogPagination>`.
  - Detail: `<ProductGallery>` (pass `sizes` if wider/narrower than 528px; owns variant scroll anchors and LCP on first frame) and `<ProductPurchaseForm model={purchase} />` (wrap in your own element to style; never rebuild its form or drop `data-fullpage` — without `data-fullpage` Buy now silently stops navigating to `/express`).
- **Keep detail-page behaviour hooks** (copy pattern from `src/themes/default/ProductDetail.astro`):
  - `model.error` rendered visibly when set (e.g. "please choose a size").
  - Price element keeps `data-price-display`, `data-base={model.priceCents}`, `data-currency={model.currency}` and `{model.priceVaries && <span>from </span>}` so variant price updates work.
  - `model.lowStock` block keeps `data-low-stock` attribute; never render a numeric stock count.
  - `model.digitalDelivery` indicator when true; `model.backHref` link; `model.related` cards use `headingLevel="h3"` (or correct outline level).
  - Optional share button only if you keep the progressive `data-share`, `data-share-title`, `data-share-label` pattern (`hidden` until JS enables it); omitting share is fine.
- **Required markers and rules:**
  - `role="status"` on catalog empty state.
  - `class="markdown-content"` on product description HTML container (`set:html={model.descriptionHtml}`) and on `ContentPage` article; `style={model.layoutStyle}` on `ContentPage` article.
  - Every `<nav>` has a non-empty accessible name (`aria-label="Primary"`, etc.).
  - Public `prod_`/`pimg_` ids only; `formattedPrice` for display (server-authoritative money); `inStock` boolean only; **never** `Astro.locals`, `Astro.request`, `Astro.url`, `Astro.response`, DB or storage imports anywhere in `src/themes/<id>/` (including helper `.ts` files).
  - Leave the cart drawer in `Layout.astro` — do not render it or nest fixed dialogs inside a sticky/`backdrop-filter` header. Header renders on checkout, cart, account and Admin login too: keep it legible and functional on those pages (never overlay header text onto a dark hero assuming all pages have a hero).

## Styling, CSS and tokens rules

- Declare the **complete semantic `@theme` token set** in `tokens.css` — these have **no fallback**, so omitting one breaks utilities across core components:
  - Colors: `--color-brand`, `--color-brand-hover`, `--color-ink`, `--color-accent`, `--color-paper`, `--color-line`, `--color-surface`, `--color-muted`, `--color-faint`, `--color-on-brand`. Check WCAG AA contrast: `--color-ink` on `--color-paper` and `--color-surface` (≥ 7:1 ideally), `--color-muted` and `--color-faint` on `--color-paper`/`--color-surface` (≥ 4.5:1 — follow `default/tokens.css`'s lead, avoid gray-400 text), and `--color-on-brand` on `--color-brand` and `--color-brand-hover` (≥ 4.5:1). Also check core checkout/cart/account pages against your tokens: `--color-surface` cards and `--color-brand` buttons appear outside your templates too!
  - Fonts: `--font-sans`, `--font-serif` (and `--font-mono` only if you want an extra utility — not required).
  - Radii: `--radius-md`, `--radius-lg`.
- Outside `@theme`, set `--page-max`, `--page-pad-x`, `--page-pad-y`, `--prose-*` (`--prose-measure`, `--prose-leading`, `--prose-h1-size`, `--prose-h1-tracking`, `--prose-h2-size`, `--prose-h2-tracking`, `--prose-h3-size`) and `--focus-ring` (high-contrast ring colour that works on light surfaces and your dark/coloured blocks; add a scoped `--focus-ring` override inside a dark container class if needed). **Never** set `outline: none` or suppress focus rings.
- All custom CSS lives in `src/themes/<id>/tokens.css`. **Never** put `<style>` blocks or CSS `@import` in `.astro` files (`npm run theme:check` rejects them and it would load under every design).
- Prefix every custom selector and keyframe with your theme id, e.g. `.stillwell-hero`, `@keyframes stillwell-fade`. Prefer Tailwind utilities for layout in templates and reserve custom classes in `tokens.css` for what utilities can't cleanly express (complex typography, decorative borders, texture, subtle hover transitions, print-like rules).
- Respect `prefers-reduced-motion: reduce` for any custom animation/transition. Keep motion restrained and fast; avoid heavy scroll listeners, client-side JS dependencies or custom client scripts for core shopping behaviour.
- **Fonts:** system stacks are fastest and cost zero bytes. If a display font is essential to the identity (like `runway` and `lab`), self-host a subset **SIL Open Font License** font file inside `src/themes/<id>/fonts/`, declare `@font-face` in `tokens.css` with relative `url()` (loads only when this design is active), include `fonts/OFL.txt`, and add the source + commit/version + license to `THIRD_PARTY_NOTICES.md`. Keep total font payload small (≤ ~60 KB woff2 per family/weight if possible; ≤ 2 families). Never hotlink Google Fonts or commercial foundry fonts without a redistributable license. State font licensing for Prestige's serif look etc. by choosing lookalike system serifs or OFL fonts, never foundry copies.

## Shared quality bar and acceptance checklist

Every implemented design must pass all of these before its PR is merged, and results must be written in the PR (describe only what was actually tested).

### Functional & edge-case matrix (desktop 1280/1440px and phone 360/390px)

1. **Routes:** `/` (catalog home, `trail` empty, `eyebrow` shown), `/products`, at least one category page (`trail` non-empty, children in `model.categories` or none), `/search` with hits and with 0 results, product detail (single image, multi-image gallery, variant product), cart drawer open, `/cart` or checkout page header/footer check, a merchant Markdown content page (`ContentPage`), and Admin → Settings → Design picker showing the new `preview.svg`.
2. **Catalog density:** 30 demo products, 4 products (partial last row on 3-col grid), 2 products, 1 product, and **0 products** (`role="status"` empty state). Last row must look intentional — e.g. normal left-aligned track or grid-auto flow with deliberate column span, never stretched lone cards that break rhythm unless that stretch is a deliberate, tested signature.
3. **Availability & variants:** out-of-stock card (`!card.inStock` badge readable at card corner/below title, card link still works) and sold-out product page (`purchase.soldOut`, disabled submit inside `<ProductPurchaseForm>`); low-stock item (`data-low-stock` visible); product with variants (select each variant → price updates via `data-price-display`, gallery scroll anchor works, required variant validation shows `model.error`); product with extras/checkbox add-ons (`purchase.extras` styled inside form); product with `digitalDelivery` true; cart disabled (`model.cart.enabled === false`) and account disabled states render no dead controls.
4. **Store shell variants:** store with uploaded `model.logo` and store with text `storeName` fallback; announcement bar set (with and without `href`) and unset; many `headerLinks` (no truncation or overlap with search/cart — follow `default/Header.astro`'s `roomForLinks` thinking or clean wrapping/disclosure); `footerLinks` rendered cleanly with store attribution/minshop credit pattern consistent with other themes. Merchants worldwide: prices like `$24.00`, `¥3,000` (no decimals), `1.234,50 KWD`-style formatted strings render via `formattedPrice` without clipped tabular figures or awkward wrapping.
5. **Keyboard & accessibility:** full keyboard pass with Tab / Shift+Tab / Enter / Space / Escape on phone-width menu and desktop: mobile `<StoreNav>` disclosure opens/closes and its links are reachable, skip/focus order logical, **every interactive element shows a clearly visible focus ring** (including links over photos, coloured collection tiles and dark footers), labelled `<nav>` landmarks, colour never the sole indicator of sold-out or current page, alt text handled by `StoreImage`, touch targets comfortable (~40–44px) on phone.
6. **Switching & commerce:**
   - No-rebuild runtime switching: build once, switch among all designs (the 6 existing + yours) in Admin → Settings → Design, confirm next page load changes stylesheet/design and pages stay cached-tagged/purged as designed. In dev, verify `?design=<id>` preview works. Never edit `src/styles/themes/*` by hand.
   - Existing cart and checkout flow unchanged: add variant to cart → drawer opens (`data-cart-open` hook) → update quantity → Buy now navigates to `/express` (`data-fullpage`) → complete a **no-charge demo purchase** (demo payment method; never real cards, never Stripe live keys) and confirm the order records the right item/variant/currency. Confirm no design CSS breaks checkout inputs/buttons (`--color-brand`, `--color-surface`, `--color-ink`, `--radius-*` are shared with core checkout/account pages).
7. **Automated checks and review (before merge):**
   - `npm run theme:check`
   - `npm run test:storefront-contract`
   - `npm run verify` (full suite: vitest, `astro check`, theme check, demo asset/seed tests, built CSS check, integration tests on built Worker, MCP checks). Use `D1_TEST_PORT=<free port>` if default port conflicts. Stop `npm run dev` first. GitHub Actions never start in this repo — paste the passing local/remote summary into the PR.
   - Run `/code-review` against `docs/brief.md` and Task 12's scope/rules before merging; fix confirmed findings and re-run checks. Merge your own PR once tests and review pass (Task 12 touches no admin access and no DB schema, so it does not need the admin/DB maintainer gate — the Stillwell/Tutti maintainer build orders above still apply).
8. **PR deliverables:**
   - Reviewable preview: a reachable preview URL where available, or exact local/preview checkout run steps + `?design=<id>` instructions and what you personally verified. Do not claim a deployed URL works unless tested.
   - Screenshots (desktop ~1440px wide and phone ~390px wide) of **homepage**, **collection/category page**, and **product page** — six images minimum — plus any states unique to that design (e.g. collection index for Tutti, sold-out/sparse state), embedded on the PR from a persistent upload or committed doc/preview location per repo convention (do not bloat repo history with multi-MB raw PNG dumps in `public/`).
   - At least one hero screenshot **suitable for the public README** (clean, well-lit, full-width storefront view, no devtool bars, no browser chrome cut off, crisp typography).
   - Hand-drawn/original `preview.svg` at 320 × 200 matching the design's actual look.

## Licensing, reference use and image rules

### References are study material, never source material

- Every brief links **actual, verified live reference URLs** (checked over HTTP when these briefs were written; note bot rate-limits like BAGGU's 429 are bot protection, not dead pages). Use references to study layout rhythm, navigation patterns, collection browsing, product-page hierarchy, typographic proportion and how photography is staged.
- **Never copy** HTML, Liquid templates, CSS/Tailwind config, JS, Shopify section settings, illustrations, icons, logos, photography, font files or brand copy from any reference theme or store. Write original Astro and CSS from scratch against StoreKit MCP models.
- **Never put reference brand names** (Prestige, BAGGU, Patagonia, Papier, East Fork, etc.) inside `src/themes/`, storefront copy, product names, alt text or `DESIGNS` descriptions. They belong only in `docs/designs/` and PR descriptions as cited design references.
- **Third-party code/icons:** if you adapt an MIT/ISC component or icon (e.g. Heroicons or Feather, as `corner` and `default` do), keep its license header comment and record project, source URL and commit/license in `THIRD_PARTY_NOTICES.md`. Prefer original inline SVGs drawn by you for decorative marks.

### Catalog photography vs. new images

- **Primary photography = the existing demo catalog**, already seeded with redistribution-cleared images and descriptions (`public/demo-products/`, `docs/demo-assets.md`, `docs/demo-assets.json`, verified by `npm run check:demo`). Templates receive product images on `card.image`, `model.heroImage`, `model.images`, so **reference them only through `<StoreImage>`** from props — never hardcode `/demo-products/...` paths into `src/themes/`. Do not modify seeds, product ids, prices or existing demo photos in Task 12.
- **Avoid new bundled images unless the composition genuinely needs one** (e.g. a non-product decorative texture or spot illustration). Prefer pure CSS gradients, borders, SVG line/shape motifs drawn originally by you (inline SVG or small `.svg` inside `src/themes/<id>/`, referenced from `tokens.css` via relative `url()` so it loads only under this design). Never use hardcoded photo `<img>` banners that break when a merchant sells different goods.

### If you do create or fetch a new image

Follow this strict order and record the result in `docs/designs/assets.md` (and `THIRD_PARTY_NOTICES.md` if the asset/license belongs there):

1. **First choice — generate original images with Neon `gemini-nano-banana-3`:**
   - Use the remote environment's configured Neon image-generation access for model `gemini-nano-banana-3`. Use credentials already present in the remote runtime/tooling — **never print, echo, log or commit keys or tokens**, never write them into files, and never ask to paste secrets into chat or committed docs.
   - Prompt for wholly original photographs/illustrations: no brand logos, no trademarked characters/shapes, no legible text/watermarks/signage, no real people's likenesses, no reference-site imitations ("in the exact style of artist X" is disallowed — describe lighting, palette, composition and materials instead).
   - Save generated output locally, downscale/convert to optimized `.webp` (or high-quality `.jpg` where appropriate, ≤ ~200 KB for a wide hero, ≤ ~80 KB for textures), place under `src/themes/<id>/` and reference from `tokens.css` with relative `url()`. Log the model name (`gemini-nano-banana-3` via Neon), generation date, concise prompt summary, file path, dimensions, byte size and SHA-256 in `docs/designs/assets.md`.
2. **Fallback — Pexels with the Pexels License (only if Neon `gemini-nano-banana-3` is unavailable or fails after bounded retries):**
   - Use real Pexels pages on `https://www.pexels.com/` (find via Pexels search or API with remote-configured credentials). Do not hotlink `images.pexels.com` from templates/CSS — download, resize/compress and bundle locally.
   - Verify and record: exact Pexels photo page URL (e.g. `https://www.pexels.com/photo/...`), photographer name, retrieval date, license name and URL `https://www.pexels.com/license/` (free to use, modification allowed, no attribution required — still credit the photographer in `docs/designs/assets.md`), and SHA-256 of the optimized bundled file.
   - Respect Pexels restrictions: do not use identifiable people in a way that implies endorsement of a brand/product they aren't endorsing, do not bundle images whose main subject is another company's trademarked product/logo as decorative art, and do not redistribute unaltered stock photos as standalone stock. Keep photos generic (surfaces, landscapes, paper textures, abstract light) so they suit many merchants.
3. **Strictly forbidden:**
   - **No ChatGPT / OpenAI image generation** of any kind (no GPT-image / DALL·E / ChatGPT-generated images), even for placeholders later replaced.
   - No scraping or hotlinking images from Prestige, BAGGU, Patagonia, Papier, East Fork, The Poster Club, PSTR Studio, Galen Leather, Glow Recipe, or any reference site.
   - No committing secrets, API keys, `.env` files, bearer tokens or signed URLs containing credentials.
   - No unlicensed fonts, commercial theme screenshots or copied SVG illustrations.

### Provenance ledger

`docs/designs/assets.md` is the single ledger for non-product images bundled with Task 12 designs. A design whose CSS/templates use **only** existing model images, CSS gradients and hand-written inline SVG must state "No bundled raster images; no external assets" in its brief and needs zero rows in `assets.md` (still list any OFL font files in `THIRD_PARTY_NOTICES.md` and note them in the brief). `assets.md` itself lives inside `docs/designs/`, which Task 12 doc ownership explicitly includes.
