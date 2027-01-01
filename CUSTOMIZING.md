# Customizing your storefront

Your own design and `src/styles/overrides.css` belong to your store. Updates will
not rewrite them, and you can change them without reading the payment, database,
or caching code.

Every build carries all the designs in `src/themes/`. The merchant picks one in
**Admin → Settings → Design**, and shoppers see it on their next page, with no
rebuild. (Tested on a local build, and on Cloudflare with page caching on, where the
switch cleared the cached pages at once. If that fails, they refresh within 10 minutes.)
Changing how a design looks, or adding one, is source work: edit, build,
deploy. (In file names and code a design is called a "theme".)

## What you own

| File | What it controls |
| --- | --- |
| `src/themes/<your-theme>/` | Your own design: a copy you make. See [Adding your own design](#adding-your-own-design). |
| `src/styles/overrides.css` | Optional overrides applied after your theme's tokens. |
| `src/themes/<your-theme>/Header.astro` | Logo, announcement bar, navigation, search, cart and account placement. |
| `src/themes/<your-theme>/Footer.astro` | Footer navigation and store attribution. |
| `src/themes/<your-theme>/ProductCard.astro` | Every product card — catalog, category, search, and the "You may also like" row. |
| `src/themes/<your-theme>/ProductGrid.astro` | How a list of cards is laid out: catalog, category, and search results. |
| `src/themes/<your-theme>/Catalog.astro` | The catalog at `/` and `/products`, and every category page: headings, category links, sort, empty state. |
| `src/themes/<your-theme>/ProductDetail.astro` | The product page: gallery, details, purchase panel, and recommendations. |
| `src/themes/<your-theme>/ContentPage.astro` | The frame around a merchant's Markdown page. |
| `src/themes/<your-theme>/tokens.css` | Your theme's design tokens: the `@theme` block (colors, fonts, radii), the prose and container scales, and any other CSS the design needs. |
| `src/themes/<your-theme>/preview.svg` | The small picture of your design in the Admin picker, 320 × 200. |

That is the whole store-owned surface.

### The header renders on every page

That includes cart, checkout, payment, account, and Admin login — not just
browse pages. A header that breaks is a checkout that breaks, so keep the core
controls listed below and change where they sit rather than what they emit.

## What you don't own

`src/features/storefront/` is upstream: the presentation models your templates
receive, and the controls they compose. `src/layouts/Layout.astro`, the other
files in `src/styles/`, and everything under `src/features/` and `src/pages/` are
application code.

The split is not about trust — your templates are ordinary source with full
build-time authority. It is about surface area: a visual change should not
require you to understand cache tags, SEO invariants, or inventory rules, and it
should be impossible to break them by accident.

## The product card contract

Your card receives a `ProductCardModel`:

```ts
interface ProductCardModel {
  id: string;              // prod_ public ID — never a database row ID
  name: string;
  href: string;            // root-relative product URL
  image: StorefrontImage;  // already resolved: src, srcset, sizes, alt, priority
  formattedPrice: string;  // already formatted in the store's currency
  inStock: boolean;        // availability only — never a quantity
}
```

Every value arrives finished. Do not recompute prices, build image URLs from
keys, or derive availability from a stock number — those are decided upstream,
where the store's settings are known.

A minimal card:

```astro
---
import type { ProductCardModel } from '../../features/storefront/models';
import StoreImage from '../../features/storefront/controls/StoreImage.astro';

interface Props {
  card: ProductCardModel;
  index?: number;
  headingLevel?: 'h2' | 'h3';
}

const { card, headingLevel = 'h2' } = Astro.props;
const Heading = headingLevel;
---

<li>
  <a href={card.href}>
    <StoreImage image={card.image} class="w-full" />
    <Heading>{card.name}</Heading>
    <p>{card.formattedPrice}</p>
    {!card.inStock && <span>Sold out</span>}
  </a>
</li>
```

### Controls you must keep

Render images through `<StoreImage>`. It owns the responsive attributes, the
aspect hint that prevents layout shift, and the LCP behavior for the first card
on a page. Copying its markup to adjust spacing loses all three — wrap it or
pass `class` instead.

Pass `sizes` too when your tiles are much wider or narrower than a 352px card,
for example `sizes="(min-width: 64rem) 66vw, 100vw"` on a large opening tile.
Stores with on-demand image sizes use it to choose the file, and a wrong hint
means a blurry photo.

## The product grid contract

`ProductGrid.astro` receives `cards`, a list of `ProductCardModel`, and lays them
out. The catalog, category pages, and search results all use it, so try it with
any number of cards from 1 to 24 and check that the last row still looks
deliberate.

## The shell contract

`Header.astro` and `Footer.astro` receive a `StorefrontShellModel`: store name,
resolved logo, announcement, header and footer links, and `enabled`/`href` pairs
for search, cart, account, and blog. Merchant links are pre-filtered to targets
that are actually publishable, so you cannot render a dead link.

Four controls carry behavior your template must not reimplement:

| Control | What it owns |
| --- | --- |
| `<StoreNav>` | Inline links plus the mobile `<details>` disclosure, which works with no JavaScript. |
| `<StoreSearch>` | GET method, the `q` field, the search landmark, the accessible label. |
| `<StoreCartControl>` | The `data-cart-open` and `data-cart-count-label` hooks the drawer script depends on. |
| `<StoreAccountControl>` | The account destination, which middleware guards. |

Each takes a `class` for placement and styling. Reimplementing one is the one
change most likely to break something silently: the cart drawer script fails
soft, so a header missing its hooks looks fine and simply stops opening.

The cart drawer itself lives in `Layout.astro`, next to the script that drives
it. Leave it there — nesting a fixed dialog inside the sticky, backdrop-filtered
header changes its positioning context.

## The catalog contract

`Catalog.astro` receives a `CatalogPageModel`: eyebrow, heading, trail, category
links, product cards, and finished `sort` and `pagination` models. It runs no queries
and reads no query parameters — the loader has already parsed, bounded, and
validated everything, and tagged the response for cache invalidation.

Three controls to keep:

| Control | What it owns |
| --- | --- |
| `<CatalogTrail>` | The breadcrumb on a category page: its landmark, its name, and `aria-current`. |
| `<CatalogSort>` | Sort links whose hrefs encode the direction flip and deliberately drop `page`. |
| `<CatalogPagination>` | The pagination landmark, `aria-current="page"`, and `rel=prev`/`rel=next`. |

Those URLs are not cosmetic: they decide which pages exist, which one is
canonical, and how many cache entries the catalog occupies. Restyle the controls
with `class`; don't rebuild their links.

The same `Catalog.astro` renders `/`, `/products`, and every category page, which is
why sort and page links are built from the current path rather than a hardcoded
one. On a category page `model.trail` leads back to the shop and `model.categories`
holds that category's children. On the catalog the trail is empty and
`model.eyebrow` is shown instead.

## The product page contract

`ProductDetail.astro` receives two models. `model` is presentation — name,
formatted price, categories, gallery images, related cards, availability.
`purchase` is everything the buy controls need, with the decisions already made:
`soldOut` accounts for variant-level inventory, and `showAddToCart`/`showBuyNow`
already fold in the store's cart and buy-now toggles and whether any payment
rail can actually take money.

The route keeps the 404, the page metadata, and the JSON-LD. Those are not
presentation, and getting them subtly wrong is invisible on the page.

| Control | What it owns |
| --- | --- |
| `<ProductGallery>` | Frame anchors the variant selector scrolls to, LCP treatment on the first frame only, keyboard access to the photo strip, and thumbnail names. |
| `<ProductPurchaseForm>` | Form actions and methods, `product_id`/`variant_id`/`extra` field names, sold-out and required states, and `data-fullpage`. |

`data-fullpage` deserves a specific warning. The shell's cart script intercepts
submits to open the drawer; that attribute is what tells it to stand back so
Buy now performs a real navigation to `/express`. Rebuild the form without it
and nothing errors — Buy now just quietly stops working.

`<ProductGallery>` takes a `class`, `soldOutLabel` if you want different wording,
and `sizes` if you show the main photo much wider or narrower than 528px. `<ProductPurchaseForm>` takes neither: wrap it in an element of your own
and style it from `tokens.css`.

## The content page contract

`ContentPage.astro` receives a title and `html` that is **already rendered from
Markdown and sanitized**. Embed it; do not parse, escape, or transform it. The
trusted-HTML boundary is upstream, and re-handling it here either double-escapes
a merchant's page or moves the XSS surface into an editable file.

Two things are contract rather than design:

- **`class="markdown-content"`** is what the prose styles are scoped to. Remove
  it and every heading, list, and link in every merchant page loses its
  typography at once, with nothing in the markup to explain why.
- **`style={model.layoutStyle}`** carries the width and title alignment the
  merchant picked in Admin. Drop it and every page reverts to the default.

The prose scale itself is yours, in your theme's `tokens.css` (outside the `@theme` block):

```css
:root {
  --prose-measure: 48rem;
  --prose-leading: 1.75;
  --prose-h1-size: 2.25rem;
  --prose-h1-tracking: -0.02em;
  --prose-h2-size: 1.5rem;
  --prose-h2-tracking: -0.01em;
  --prose-h3-size: 1.125rem;
}
```

These are plain custom properties, deliberately outside the `@theme` block:
core CSS reads them directly and they generate no utilities. Every rule that
reads one keeps the current value as its fallback, so replacing this file with a
design system's tokens and omitting one degrades to today's design rather than
to an unstyled heading.

A merchant's per-page layout preset still wins over `--prose-measure`. That is
intentional: their explicit choice of a wide or centred page outranks a theme
default.

## Page container

The width and padding of the page are yours, via tokens the layout reads:

```css
:root {
  --page-max:   72rem;    /* content column width */
  --page-pad-x: 1.5rem;   /* horizontal padding */
  --page-pad-y: 3rem;     /* vertical padding */
}
```

Declare them in your theme's `tokens.css`. Omit any and it falls back to the value
above, so a theme that says nothing renders like the default. A dense design can
widen and tighten; an editorial one can narrow.

To run an element full-bleed to the container edge, use a negative margin equal
to your own `--page-pad-x`.

## Markers to keep

A few attributes are contract rather than styling. Reword and restyle what is
inside them; keep the marker. Each exists because the state it names would
otherwise be indistinguishable to an automated check — or to a screen reader.

| Marker | Where | Why |
| --- | --- | --- |
| `role="status"` | Catalog empty state | An empty catalog must announce itself, not render a blank grid. |
| `data-low-stock` | Product page scarcity note | Keeps scarcity distinguishable from normal availability without publishing a count. |
| `class="markdown-content"` | Content page | The hook every prose style is scoped to. |

## Two conventions the contract tests enforce

**Navigation landmarks carry a non-empty accessible name.** The name itself is
yours — "Primary", "Shop", "Main" all pass. An unlabelled `<nav>` does not.

**`<StoreNav>` renders merchant links twice**, once in the inline row and once
in the mobile disclosure, so navigation is reachable at every width with
scripts blocked. That duplication is deliberate and asserted; if a design
genuinely needs a single responsive navigation, that is a change to the control
upstream, not a test to relax in your theme.

## Rules

1. **Public IDs only.** Never render a numeric row ID.
2. **Money is server-authoritative.** `formattedPrice` is for display; a price
   posted back from a template is not trusted.
3. **No database or storage access.** Templates receive models, not queries.
4. **No request context.** `Astro.locals`, `Astro.request`, `Astro.url`, and
   `Astro.response` are unavailable by policy. If you need a value, it belongs
   in the model — open an issue rather than reaching around it.
5. **Availability is a boolean.** Exact stock counts stay private.

## Styling

Tokens live in your theme's `tokens.css` (`src/themes/<your-theme>/tokens.css`),
in a Tailwind v4 `@theme` block, and become utilities automatically —
`--color-brand` gives you `bg-brand`, `text-brand`, and so on. Structure is
expressed with Tailwind utilities in your own markup.

`src/styles/overrides.css` is a different, later layer: ordinary custom-property
overrides applied AFTER your theme's tokens. Its normal state is empty. Use it
for values you want to survive switching themes, or when adopting a design
system's variables wholesale; everything that defines your theme's look belongs
in the theme's own `tokens.css`.

Two token families behave differently when omitted, and the difference
matters:

- The **page and prose properties** (`--page-*`, `--prose-*`) are read by core
  CSS through `var()` with literal fallbacks. Omit one and that rule renders
  exactly as the default does.
- The **semantic `@theme` tokens** (`--color-*`, `--font-*`, `--radius-*`)
  have NO fallback: they are what generates the utilities. A theme that omits
  `--color-brand` doesn't get the default brand — `bg-brand` simply stops
  being generated. Every theme must therefore declare the complete semantic
  surface; the contract suite enforces the required names for every theme in
  the tree.

Each design is compiled into its own stylesheet, holding its own utilities and no
other design's, and a page links only the active one. Generated files under
`src/styles/themes/` wire that up; never edit or commit them. Classes you add in
your theme are picked up without touching any config file.

**Put extra CSS in `tokens.css`, never in a `<style>` block or a CSS import in a
template.** Astro bundles those into the page, so shoppers would download them
under every design. `npm run theme:check` rejects them. Start your class names
with your design's id, for example `.acme-hero`. A font or image that `tokens.css`
points to with a relative `url()` loads only while your design is active.

**Keyboard focus is handled for you** in `src/styles/storefront.css`: one ring,
with a gap in the page colour so it shows on any background. Set `--focus-ring` to
recolour it, for the whole design or for one dark area. Never remove it.

Admin is deliberately NOT part of any of this: it compiles its own stylesheet
(`src/styles/admin.css`) with a frozen palette, so authenticated Admin pages
look the same in every store, under any theme, including dark ones.

Upstream controls keep the functional styling they need — state, accessibility,
and layout classes stay inside them. All except `ProductPurchaseForm` accept a
`class` for their root. On `StoreNav`, `CatalogSort`, `CatalogPagination`,
`StoreCartControl` and `StoreAccountControl` it replaces the default classes, so
pass the full set you want.
`StoreNav` takes two, `class` and `disclosureClass`, because it renders an
inline row and a mobile disclosure at different breakpoints and one prop could
only reach one of them. Restyling every internal part of a control is not
supported in this release.

## After you change something

```bash
npm run theme:check && npm run test:storefront-contract
```

The first enforces the import and request-context boundary, following each file
through its local dependencies — a control that imports a helper that imports a
binding is caught, not just a direct import.

The second renders every design's components from their models and asserts what has
to hold for any of them: public IDs rather than row IDs, no stock counts, resolved
image URLs, LCP priority on the first card only, form and landmark semantics,
and the behavior hooks the cart drawer depends on. It ignores classes, wrappers,
copy, and layout, so a redesign should pass it unchanged.

It does not start a Worker, so it says nothing about response headers. Cache
control and cache tags are checked by the integration suite in `npm run verify`,
against a real built Worker.

Then look at the result:

```bash
npm run dev
```

Add `?design=<your-theme>` to any address to see that design without changing the
store's setting. This works in `npm run dev` only. Stop the dev server before you
run the tests or a build in the same folder, and start it again after: they clear
the package cache it is using.

Check `/`, `/products`, a category, a search result, and a product page, at
mobile and desktop widths. Try a long product name, a sold-out item, and an
empty search — those are where card layouts break.

`npm run test:storefront-equivalence` is a different tool: it asserts your HTML
matches the *default* design byte-for-byte. It exists for upstream extraction
work. If you have customized anything, it is supposed to fail, and it is not
part of `npm run verify`.

## Adding your own design

The shipped designs in `src/themes/` are improved by updates to this project. Keep
your work in a design of your own, so an update can never collide with it. The ids
`default`, `studio`, `market`, `corner`, `runway` and `lab` are reserved.

1. Copy the shipped design closest to what you want:

   ```bash
   cp -R src/themes/default src/themes/your-store
   ```

2. Add it to the list in `src/features/design/designs.ts`: the folder name as the
   `id` (lowercase letters, digits and single hyphens), a name, and one sentence
   describing it. The name and sentence are what the merchant reads in Admin.
3. Replace `preview.svg` with a small picture of your design.
4. If shoppers should see it before anyone picks a design in Admin, name it in
   `theme.config.json`: `{ "theme": "your-store" }`. That file also names the
   design a store falls back to when its saved one no longer exists.

Then run the gates:

```bash
npm run theme:check
npm run test:storefront-contract
npm run verify
```

**What you owe when you copy one.** `default`, `studio` and `market` are minshop's
own designs; all they borrow is the Feather share icon. `corner` is adapted from HyperUI and
uses Heroicons, and `runway` and `lab` each include one font under the SIL Open Font
License. If you copy those, keep the credit comments, the `fonts/OFL.txt` file, and
their entries in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Resetting a file

Your templates are ordinary tracked files, so git is the undo:

```bash
git checkout HEAD -- src/themes/acme/ProductCard.astro
```

(Replace `acme` with your theme id.) Work on a branch when making large changes,
so the default is always one command away.

## Caching

Template changes take effect on deploy — the deploy purges the previous
version's HTML. Switching design in Admin purges it too, so shoppers get the new
design on their next page. Admin-managed content (products, logo, navigation) purges on its
own schedule and needs no template change.

## Featured storefront

Choose **Admin → Settings → Home page → Featured storefront** or pass `home_page: "showcase"` to `update_store_settings`. The default remains the product list. The featured homepage links to the full catalog at `/products`. It selects the newest product for the opening, the next four for New arrivals and the sixth for a spotlight. It previews up to six collections represented among the newest 24 active products. Missing sections drop out automatically.

The theme's ProductGrid renders each shelf. An optional `Opening.astro` receives the lead card and a model with heading, eyebrow and category links. See Stillwell for an example. The shared fallback uses the theme tokens. Respect `model.listingOnly` in Catalog to avoid repeating the opening on Shop all.

In a product description, use a level-two heading such as `## + Materials` followed by a blank line and the body. This creates an expandable section ending at the next level-one or level-two heading. Regular headings stay open. Content pages keep standard Markdown.
