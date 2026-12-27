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
