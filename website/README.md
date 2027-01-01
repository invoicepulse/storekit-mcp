# StoreKit MCP website and interactive demos

Use Node 22.23.4 or newer on the Node 22 line. Run these commands from the repository root.

```sh
npm ci
npm run website:build
python3 -m http.server 8783 --bind 127.0.0.1 --directory website/dist
```

Open [the gallery](http://127.0.0.1:8783/demo/) or [Dotparade](http://127.0.0.1:8783/demo/dotparade/). Serve the output at the origin root with directory indexes. The previews use absolute paths, so opening the HTML from disk or mounting it under a subdirectory will break links.

[![The gallery on desktop](../docs/media/templates/templates.webp)](../docs/media/templates/showcase.webp)

| Phone preview | Simulated checkout | Setup prompt |
| --- | --- | --- |
| ![Dotparade](../docs/media/templates/mobile.webp) | ![Reviewing a demo order](../docs/media/templates/order.webp) | ![Dotparade selected in setup](../docs/media/templates/handoff.webp) |

## What visitors can try

Each design has a fictional shop, a featured homepage, four collections and twelve products with two options each. Switch collections on the homepage, open Shop all for the full catalog, or expand product details and care instructions. On desktop, Phone scales a 390 × 844 viewport to fit. On phones up to 560 CSS pixels wide the preview uses the available screen without a bezel. The toolbar switches templates and viewport sizes. The address bar follows product and collection pages so visitors can share a link. Changing templates opens the new shop's homepage.

Search, prices, the cart and checkout run in the browser. Each tab stores a separate cart per template in session storage. If storage is disabled, the cart lasts only until the page changes. Checkout shows a simulated receipt and never requests personal details, takes payment, changes stock, sends email or creates a real order.

**Use this template** opens the setup prompt. The three-line preview stays compact while Copy puts the complete instructions on the clipboard. Choose the standard 30-product demo catalog or an empty store. The prompt includes a first-run URL such as `/admin/setup?design=tutti&catalog=sample&home=showcase` for Dotparade. The query only preselects the design, sample catalog and featured homepage. The merchant confirms it in the normal protected setup form. Existing stores can switch in Admin → Settings → Design. The fictional brands and preview photos stay on this site.

## Build and checks

The build renders the actual storefront Worker in a temporary Miniflare store per design with outbound requests blocked. The exporter keeps the active design's CSS, replaces store links and forms with local equivalents and discards the live scripts. Only the static result ships. After a storefront build, `npm run website:export` rebuilds the site and checks the exported pages, assets, allowed routes and form destinations. CI runs this after `npm run verify`.

For the optional browser test, serve the site as above. With Playwright 1.66.1 and its Chromium browser installed separately, run `node website/demo/browser.cjs` from the repository root. This exercises desktop and phone previews, keyboard controls, product search, variants, cart isolation, simulated checkout and the setup prompt.

When Actions storage is available, the PR verification job attaches a seven-day `website-preview` artifact. Serve the extracted directory over HTTP at the origin root to try the demos without a StoreKit checkout. If the upload fails, the job reports a warning and the build instructions above still work. The website build and export checks remain required.

## Adding a template

Use the display name in the design registry to derive the lowercase, hyphenated public slug. Keep the internal ID stable. Add a matching file in `demo/catalogs/`, twelve numbered WebP images in `demo/photos/<slug>/` and a storefront screenshot in `demo/covers/<slug>.webp`. The exporter generates the setup options from the registry. Each catalog records the art direction for its images. The 168 demo product images were generated for this project with Gemini Nano Banana 3 via Neon, cropped from four-panel compositions and encoded as WebP. The gallery covers are Chromium captures of those shops.

The original six Field Supply screenshots on the homepage use the standard demo catalog. The Lab announcement illustrates the [tested workflow](../docs/research/task8-fresh-deployment.md). See [credits](../THIRD_PARTY_NOTICES.md).

## Deployment

Confirm the domain and hosting charges with the maintainer before launch. Use a separate static site with the repository root as its working directory. Install dependencies with `npm ci`, run `npm run website:build` and publish only `website/dist` over HTTPS. No account keys, database, Admin, MCP or live Worker bindings are required at runtime. To roll back, republish the previous static build.
