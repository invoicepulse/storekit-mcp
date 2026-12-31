# Third-party notices

Code in this repo that came from other projects. npm packages are not listed here; they carry their own licences.

## minshop

- Source: https://github.com/ddyy/minshop
- Commit: `c964bf746926ae039a97d69720eee26fb97ba06f` (`main`, 11 August 2026)
- Licence: MIT, Copyright (c) 2026 Daniel Yang. The full notice is in [LICENSE](LICENSE).
- Used for: the starting code of the whole store, admin and MCP server.
- Left out: `create-minshop/` and the workflow that publishes it to npm. Its `AGENTS.md` is now `docs/codebase.md`.
- Also taken: the fix in [pull request 25](https://github.com/ddyy/minshop/pull/25) by halcycon (`f0078090`), not yet merged there, which stops a failed cache purge from breaking Admin saves.

## HyperUI

- Source: https://github.com/markmead/hyperui
- Commit: `bd3c26a53b55d9704669987dc20e10fadc1a9361` (23 December 2026)
- Licence: MIT, Copyright (c) Mark Mead. The full notice is below.
- Used for: the Corner design (`src/themes/corner/`), adapted from `public/examples/templates/storefront/1.html` and `2.html`.
- Left out: its store name and logo, Unsplash photos, ratings, reviews, filters and scripts.

## Heroicons

- Source: https://github.com/tailwindlabs/heroicons
- Version: 2.2.0
- Licence: MIT, Copyright (c) Tailwind Labs, Inc. The full notice is below.
- Used for: the storefront, search, account and cart icons in the Corner design's header.

## League Gothic

- Source: https://github.com/theleagueof/league-gothic, taken from the npm package `@fontsource-variable/league-gothic` 6.0.1
- Licence: SIL Open Font License 1.1, Copyright 2010 The League Gothic Project Authors. The full text is in [src/themes/runway/fonts/OFL.txt](src/themes/runway/fonts/OFL.txt).
- Used for: headlines in the Runway design. Three files: basic Latin, extended Latin, and Vietnamese.

## Instrument Sans

- Source: https://github.com/Instrument/instrument-sans, taken from the npm package `@fontsource-variable/instrument-sans` 6.0.0
- Licence: SIL Open Font License 1.1, Copyright 2022 The Instrument Sans Project Authors. The full text is in [src/themes/lab/fonts/OFL.txt](src/themes/lab/fonts/OFL.txt).
- Used for: all text in the Lab design. Two files: basic Latin and extended Latin.

## Feather

- Source: https://github.com/feathericons/feather
- Licence: MIT, Copyright (c) 2013-2023 Cole Bemis. The full notice is below.
- Used for: the `share-2` icon on product pages, with its coordinates rounded. It came with minshop.

## Demo product photography

- Source: 29 photographs on Unsplash, plus one original AI-generated bamboo charger image. Exact sources and creators are recorded in [docs/demo-assets.md](docs/demo-assets.md), with source/output hashes in [docs/demo-assets.json](docs/demo-assets.json).
- Licence: the 29 stock photos use the [Unsplash License](https://unsplash.com/license). The generated charger is dedicated to [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); its model and prompt are in the manifest. Premium Unsplash+ sources are deliberately not used.
- Used for: the optional 30-product demo catalog. The images are cropped or padded to 1200 × 1200 and encoded as WebP with metadata stripped. They illustrate demo products and are not pictures of a merchant's inventory.
- The Unsplash photos must not be sold unmodified or compiled to replicate a similar or competing photo service.

## MIT licence text

For HyperUI, Copyright (c) Mark Mead; Heroicons, Copyright (c) Tailwind Labs, Inc.; and Feather, Copyright (c) 2013-2023 Cole Bemis:

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Project website

The website uses the Latin variable subsets of [Newsreader](https://github.com/productiontype/Newsreader)
(@fontsource-variable/newsreader 6.0.2) and [DM Sans](https://github.com/googlefonts/dm-fonts)
(@fontsource-variable/dm-sans 6.0.1). Both are distributed under the SIL Open Font License 1.1.
See [Newsreader licence](website/assets/newsreader-LICENSE.txt) and [DM Sans licence](website/assets/dm-sans-LICENSE.txt).

The storefront screenshots show the bundled [demo photography](docs/demo-assets.md).
The GitHub mark identifies the link to GitHub. GitHub retains its trademark rights.

The Claude, Codex and Google Antigravity marks are from [Lobe Icons](https://github.com/lobehub/lobe-icons/tree/979a584b5e04a0354532c3ec296092ce57d9a9c9)
(@lobehub/icons-static-svg 1.107.0, [MIT licence](website/assets/lobe-icons-LICENSE.txt)).
The marks belong to their respective owners.

The website uses Make, Zapier and n8n brand marks from the same Lobe Icons package.
The Google Sheets icon comes from [Google's asset CDN](https://www.gstatic.com/images/branding/product/2x/sheets_2020q4_48dp.png).
The Printify and Resend marks come from the [Printify press kit](https://printify.com/press-kit/)
and the [Resend brand kit](https://resend.com/brand). The marks belong to their respective owners.

## Stillwell typography

Latin WOFF2 files from @fontsource/instrument-serif 6.0.1 and
@fontsource-variable/dm-sans 6.0.2 are distributed under the SIL Open Font
License 1.1. Copyright notices and licences are in src/themes/stillwell/fonts/.

## Dotparade typography

Latin WOFF2 files from @fontsource-variable/bricolage-grotesque 6.0.3 and
@fontsource-variable/dm-sans 6.0.2 are distributed under the SIL Open Font
License 1.1. Copyright notices and licences are in src/themes/tutti/fonts/.
