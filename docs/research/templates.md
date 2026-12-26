# Choosing the starting storefront UI

Checked 27 December 2026 by one research agent. A planned second check of these claims did not run, so open the source before you rely on one. **Key** marks a fact that would change the design if it were wrong.

## Summary

Don't fork any of the three. Build the storefront from HyperUI's Storefront template and cart components: MIT licensed, Tailwind CSS v4, with the product grid, product page and cart already designed. It is plain HTML, so each screen must be converted to React. I converted the product card and cart drawer as a test. They built on current versions and passed an automated accessibility scan.

All three candidates are MIT licensed, but none is a good base:
- **danilo62x** matches your stack and needs no backend. But it contains uncredited TailAdmin and Feather Icons work, has keyboard-access problems, and only about 40% of its code serves screens you need.
- **bbulakh** is static HTML with no React, and every page loads Flaticon icons whose terms forbid redistribution.
- **QuickCart** is JavaScript on Next.js, pinned to a release with a known remote code execution flaw, and it bundles brand product photos with no stated source.

One finding goes beyond the UI: **minshop** (MIT) is already a one-store shop on Cloudflare Workers and D1, with an MCP server that can create and update products. Read it before you build.

## Recommendation

Use HyperUI at commit `bd3c26a53b55d9704669987dc20e10fadc1a9361`, on a fresh Vite, React and TypeScript app. This is the "no template" option in practice: you assemble the screens from parts, but most of the design is already done.

**Keep** (under `public/examples/`): `templates/storefront/1.html` for the header, grid and footer; `templates/storefront/2.html` for the gallery, options, quantity and related products; `marketing/carts/2.html` for the cart.

**Delete:** the "Fernweg Supply" name and logo, all Unsplash photo URLs, ratings and reviews, filters, shipping and returns promises, and the inline scripts.

**Change:** replace the 81 fixed green and blue colour classes with one brand colour, make the cart a native `<dialog>`, label the quantity buttons, and turn Checkout into the WhatsApp link.

**Attribution:** ship a `THIRD_PARTY_NOTICES.md` with the MIT text and two copyright lines: Mark Mead (HyperUI) and Tailwind Labs, Inc. (Heroicons, whose icons HyperUI embeds without credit).

I chose this over danilo62x because reworking its Portuguese routes, text, colours, icons and keyboard handling looks like more work than converting three HTML pages.

**Fallback:** ecomcn at `ebfec6b49f67ab50082bb16439d45b78231e3077`, if you want ready-made React blocks and can own about 4,000 lines.

## Facts

- The LICENSE file in danilo62x/ecommerce-react is the standard MIT text, copyright 2026 Danilo Quinelato, and the repo had 1 star and 2 commits, the last on 27 November 2026. ([source](https://github.com/danilo62x/ecommerce-react/blob/321fff6f49e54552be7731330ae2241e7775808f/LICENSE), high confidence)
- danilo62x/ecommerce-react is a TypeScript app on React 19.2.6, Vite 6.4.2, Tailwind CSS 4.3.0 and React Router 7.16.0 with mock data and no backend, so it trails the current Vite 8.4.6 and React Router 8.5.5. ([source](https://github.com/danilo62x/ecommerce-react/blob/321fff6f49e54552be7731330ae2241e7775808f/package-lock.json), high confidence)
- danilo62x/ecommerce-react contains uncredited third-party work: all 83 of its colour, shadow, text and breakpoint tokens match TailAdmin's December 2025 stylesheet, and 45 of its 65 inline icons match Feather Icons shape for shape. ([source](https://github.com/TailAdmin/free-react-tailwind-admin-dashboard/blob/dbfe4bf48d65bf246c2a722c2e2ac96589eca7ed/src/index.css), high confidence)
- In danilo62x/ecommerce-react the product card puts two buttons inside a link and shows Add to cart only on mouse hover, and the closed cart drawer is marked aria-hidden while its buttons stay in the keyboard tab order. ([source](https://github.com/danilo62x/ecommerce-react/blob/321fff6f49e54552be7731330ae2241e7775808f/src/components/product/ProductCard.tsx), medium confidence)
- About 2,013 of danilo62x/ecommerce-react's 5,031 TypeScript lines (40%) serve the grid, product page, cart and layout, and the rest includes a mock login that accepts any password and a checkout form with card number and CVV fields. ([source](https://github.com/danilo62x/ecommerce-react/blob/321fff6f49e54552be7731330ae2241e7775808f/src/stores/auth.ts), medium confidence)
- bbulakh/tailwind-ecommerce (MIT, copyright 2023 Bogdan Bulakh, 86 stars) has no React: its default 2.x branch stopped on 11 September 2023 as HTML with Tailwind CSS 3, and a separate 3.x branch, last updated 13 November 2026, moves it to Astro 7 and Tailwind CSS 4. ([source](https://github.com/bbulakh/tailwind-ecommerce/blob/deeef003d973aaa985b8ca8dfb9b8fa85fc042f7/package.json), high confidence)
- All 21 pages of bbulakh/tailwind-ecommerce, on both the 2.x and 3.x branches, load three payment icons from Flaticon, whose terms do not let users distribute or sublicense its content. ([source](https://web.archive.org/web/20261215123304/https://www.flaticon.com/legal), high confidence)
- GreatStackDev/QuickCart (MIT, copyright 2025 GreatStackDev, 184 stars, last commit 10 December 2025) is a JavaScript app on Next.js 15.1.6 and Tailwind CSS 3.4, with no TypeScript and no Vite. ([source](https://github.com/GreatStackDev/QuickCart/blob/5c3af9cd66521e4cb4a1660b9bb2d9ad324d1f5c/package.json), high confidence)
- QuickCart pins Next.js 15.1.6 exactly, a version that npm marks as vulnerable and that has a critical remote code execution flaw fixed in 15.1.9. ([source](https://github.com/advisories/GHSA-9qr9-h5gf-34mp), high confidence)
- QuickCart bundles product photos labelled as Apple, Bose, Samsung, Canon, Sony and other brands, and neither its README nor its licence says where they came from or who owns them. ([source](https://github.com/GreatStackDev/QuickCart/blob/5c3af9cd66521e4cb4a1660b9bb2d9ad324d1f5c/assets/productData.js), high confidence)
- **Key.** HyperUI's LICENSE is MIT, copyright Mark Mead, and requires its notice in all copies or substantial portions, even though HyperUI's own FAQ says attribution isn't required. ([source](https://github.com/markmead/hyperui/blob/bd3c26a53b55d9704669987dc20e10fadc1a9361/LICENSE), high confidence)
- **Key.** At commit bd3c26a (23 December 2026) HyperUI includes a two-page Storefront template, one product listing and one product page, plus three separate cart components, all in Tailwind CSS v4. ([source](https://github.com/markmead/hyperui/blob/bd3c26a53b55d9704669987dc20e10fadc1a9361/src/content/collection/templates/storefront.mdx), high confidence)
- **Key.** HyperUI publishes plain HTML with no React version, so every screen has to be converted to React and given its own state. ([source](https://github.com/markmead/hyperui/blob/bd3c26a53b55d9704669987dc20e10fadc1a9361/src/content/pages/tailwind-plus-alternative.mdx), high confidence)
- An axe-core 4.14.1 scan for WCAG 2.1 A and AA found no violations on HyperUI's two storefront pages and two of its carts at 1280 and 390 pixels wide, against 5 to 23 failing elements per page on bbulakh's live demo. ([source](https://hyperui.dev/examples/templates/storefront/2), high confidence)
- **Key.** HyperUI's inline icons come from Heroicons (MIT, Tailwind Labs, Inc.) without credit, with 9 of the 10 icon shapes in its storefront template matching Heroicons files, so this repo needs a second licence notice. ([source](https://github.com/tailwindlabs/heroicons), high confidence)
- **Key.** HyperUI's demo photos load from Unsplash, whose own licence bars selling images without significant modification, so they can't be shipped under this repo's MIT licence. ([source](https://unsplash.com/license), high confidence)
- A React version of HyperUI's product card and cart drawer type-checked and built on React 19.3.1, Vite 8.4.6, Tailwind CSS 4.3.5 and TypeScript 7.1.2 to 69.7 kB of gzipped JavaScript, and passed the same axe-core scan with the drawer open and closed. ([source](https://raw.githubusercontent.com/markmead/hyperui/bd3c26a53b55d9704669987dc20e10fadc1a9361/public/examples/marketing/carts/2.html), high confidence)
- shadcn/ui (MIT) ships dashboard, sidebar, login and signup blocks but no product, cart or checkout block, so using it alone means designing the storefront yourself. ([source](https://ui.shadcn.com/blocks), high confidence)
- ecomcn (MIT, 5 stars, last commit 19 October 2026) has React and TypeScript blocks for the grid, gallery, buy box and cart that import nothing from Next.js, but the eight blocks these screens need total 4,079 lines. ([source](https://github.com/its-Inbarajan/ecomcn/tree/ebfec6b49f67ab50082bb16439d45b78231e3077/src/registry/ecomcn), high confidence)
- ecomcn's hosted registry returned HTTP 402 on 27 December 2026, so its shadcn install commands have nothing to download and the code has to be copied from GitHub. ([source](https://ecomcn.vercel.app/r/product-card.json), high confidence)
- Storefront UI (MIT, Alokai, 2,828 stars) has React blocks for product cards, galleries, product details and order summaries, but they depend on @storefront-ui/react 4.0.3, which brings 10 runtime dependencies. ([source](https://registry.npmjs.org/@storefront-ui/react/4.0.3), high confidence)
- **Key.** minshop (MIT, Daniel Yang, 231 stars) is already a one-store shop on Cloudflare Workers, D1 and R2 that says it can run within the free plan, and its MCP server has create_product and update_product tools but none for store settings. ([source](https://github.com/ddyy/minshop/blob/c964bf746926ae039a97d69720eee26fb97ba06f/README.md), high confidence)
- Preline adds a Fair Use License on top of MIT, which every redistribution must include along with a credit and link to Preline, so every copy of this project's template would inherit those terms. ([source](https://preline.co/docs/license.html), high confidence)
- Flowbite's library code is MIT, but code copied from its documentation is under CC BY 3.0 and its Pro version is under a separate EULA. ([source](https://web.archive.org/web/20260805222705/https://flowbite.com/docs/getting-started/license/), medium confidence)
- Tailwind Plus components can't go in this repo, because their licence forbids publishing a theme, template or starter kit made from them, even for free. ([source](https://web.archive.org/web/20260825124716/https://tailwindcss.com/plus/license), medium confidence)

## Comparison

"Scan" means an axe-core 4.14.1 check for WCAG 2.1 A and AA at 1280 and 390 pixels wide. Facts were checked on 2026-12-27.

| Option | Licence, holder | Last commit | Stars | Stack | Grid, product, cart | Backend or login | Size | Accessibility | Images, fonts, icons | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| [danilo62x/ecommerce-react](https://github.com/danilo62x/ecommerce-react) | MIT, Danilo Quinelato | 2026-11-27 | 1 | TypeScript, React 19, Vite 6, Tailwind 4; 9 runtime packages | All three, plus 14 more views | None; mock login | 5,031 lines of TypeScript | Buttons inside links, hover-only Add to cart, no focus trap, "New" badge contrast 2.6:1. No live demo to scan | Unsplash hotlinks; Outfit from Google Fonts (OFL); uncredited Feather icons and TailAdmin colours (both MIT) | No |
| [bbulakh/tailwind-ecommerce](https://github.com/bbulakh/tailwind-ecommerce) | MIT, Bogdan Bulakh | 2023-09-11 (`2.x`, default); 2026-11-13 (`3.x`) | 86 | `2.x`: HTML, Parcel, Tailwind 3, Alpine.js. `3.x`: Astro 7, Tailwind 4. No React | All three, plus 18 more pages | None | About 24,000 lines, no shared components | Scan: 5 to 23 failing elements per page; no field labels on catalog, product or cart | Photos with no stated source; Flaticon icons | No |
| [GreatStackDev/QuickCart](https://github.com/GreatStackDev/QuickCart) | MIT, GreatStackDev | 2025-12-10 | 184 | JavaScript, React 19, Next.js 15.1.6, Tailwind 3; 4 runtime packages | All three; cart is lost on reload | None running; leftover Clerk, MongoDB, Inngest and Cloudinary settings | 2,191 lines of JavaScript | Product cards and thumbnails are clickable `div`s that keyboards can't reach. Demo site is offline | Brand product photos with no stated source; Outfit font | No |
| **[HyperUI](https://github.com/markmead/hyperui)** | MIT, Mark Mead | 2026-12-23 | 12,298 | HTML, Tailwind 4; needs `@tailwindcss/forms` | All three | None | 1,809 lines of HTML in the three files to convert, many repeated | Scan: no violations. The project hasn't tested with a screen reader | Unsplash hotlinks to replace; system fonts; uncredited Heroicons (MIT) | **Use this** |
| [ecomcn](https://github.com/its-Inbarajan/ecomcn) | MIT, "ecomcn contributors" | 2026-10-19 | 5 | TypeScript, React 19, Tailwind 4, shadcn/ui, `motion` | All three | None | 4,079 lines for 8 blocks | Careful in the source; not scanned because the demo is offline | No photos in the blocks; Lucide icons from npm | Fallback |
| [minshop default theme](https://github.com/ddyy/minshop/tree/c964bf746926ae039a97d69720eee26fb97ba06f/src/themes/default) | MIT, Daniel Yang | 2026-08-11 | 231 | TypeScript, Astro 7, Tailwind 4; no React | All three | Theme files take typed props; the cart reads D1 | 698 code lines in 12 files | Scan: no violations on 3 demo pages; the cart drawer doesn't manage focus | System fonts; no photos in the theme | Good second source |
| [Storefront UI](https://github.com/vuestorefront/storefront-ui) | MIT, Alokai | 2026-12-17 | 2,828 | TypeScript, React 19, Tailwind 4 | All three, as separate blocks | None | npm package with 10 dependencies, plus the blocks | Its drawer has no dialog role or focus trap | Icons ship in the package; demo photos not checked | Workable, heavier |

| Also checked | Why not |
|---|---|
| [shadcn/ui](https://ui.shadcn.com/blocks) alone | MIT, but it has no product, cart or checkout blocks |
| [Commerce UI](https://github.com/stackzero-labs/ui) | MIT and Tailwind 4, but no commits since August 2025 |
| [commercn](https://github.com/Logging-Studio/commercn) | The README says MIT, but the repo has no LICENSE file |
| [vercel/commerce](https://github.com/vercel/commerce) | Archived and deprecated; Next.js with Shopify |
| [Preline](https://preline.co/docs/license.html) | Its Fair Use License has to travel with every copy |
| Flowbite | Docs code is CC BY 3.0, and I couldn't confirm the licence of its free Blocks |
| Tailwind Plus | Its licence forbids starter kits, and it is [closed to new customers](https://tailwindcss.com/blog/tailwind-is-joining-shopify) |

## Snippets

**Download the pinned HyperUI files. HyperUI also has an MCP server, but it serves the live site rather than this commit.** ([source](https://github.com/markmead/hyperui/tree/bd3c26a53b55d9704669987dc20e10fadc1a9361/public/examples))

~~~
SHA=bd3c26a53b55d9704669987dc20e10fadc1a9361
BASE=https://raw.githubusercontent.com/markmead/hyperui/$SHA/public/examples
curl -fsSL $BASE/templates/storefront/1.html -o listing.html
curl -fsSL $BASE/templates/storefront/2.html -o product.html
curl -fsSL $BASE/marketing/carts/2.html -o cart.html
~~~

**ProductCard.tsx, converted from HyperUI and tested. The whole card is one link, with no button nested inside it.** ([source](https://raw.githubusercontent.com/markmead/hyperui/bd3c26a53b55d9704669987dc20e10fadc1a9361/public/examples/templates/storefront/1.html))

~~~
// Adapted from HyperUI templates/storefront/1.html @ bd3c26a (MIT, Mark Mead).
export type CardProduct = {
  slug: string
  name: string
  price: string
  image: string
  soldOut: boolean
}

export function ProductCard({ product }: { product: CardProduct }) {
  return (
    <article className="group relative rounded-lg has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-brand">
      <div className="relative overflow-hidden rounded-lg bg-gray-100">
        {product.soldOut && (
          <p className="absolute start-2 top-2 z-10 rounded-full bg-white px-2 py-1 text-xs font-medium text-gray-900">
            Sold out
          </p>
        )}
        <img
          alt=""
          src={product.image}
          loading="lazy"
          className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none"
        />
      </div>
      <h3 className="mt-3 text-sm font-medium text-gray-900">
        <a
          href={`/products/${product.slug}`}
          className="after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-transparent"
        >
          {product.name}
        </a>
      </h3>
      <p className="mt-1 text-sm font-medium text-gray-900">{product.price}</p>
    </article>
  )
}
~~~

**CartDrawer.tsx, converted from HyperUI and tested. The native <dialog> keeps focus inside, closes on Escape and returns focus, with no extra library.** ([source](https://raw.githubusercontent.com/markmead/hyperui/bd3c26a53b55d9704669987dc20e10fadc1a9361/public/examples/marketing/carts/2.html))

~~~
import { useEffect, useRef, type ReactNode } from 'react'

type Props = { open: boolean; onClose: () => void; children: ReactNode }

// Adapted from HyperUI marketing/carts/2.html @ bd3c26a (MIT, Mark Mead).
// The static role="dialog" div becomes a native <dialog>.
export function CartDrawer({ open, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby="cart-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
      className="my-0 ms-auto me-0 h-dvh max-h-none w-full max-w-sm bg-white p-0 backdrop:bg-gray-900/40"
    >
      <div className="flex h-full flex-col px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 id="cart-title" className="text-lg font-semibold text-gray-900">
            Your cart
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="size-11 rounded-md text-2xl leading-none text-gray-600 hover:text-gray-900"
          >
            <span className="sr-only">Close cart</span>
            <span aria-hidden="true">&times;</span>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
~~~

**One brand colour that store settings can change at runtime. The override was tested; settings.brandColor is an example name.** ([source](https://raw.githubusercontent.com/markmead/hyperui/bd3c26a53b55d9704669987dc20e10fadc1a9361/public/examples/templates/storefront/1.html))

~~~
/* src/index.css */
@import "tailwindcss";
@plugin "@tailwindcss/forms";

@theme {
  --color-brand: #047857; /* default; gives bg-brand, text-brand, outline-brand */
}

/* In TypeScript, after loading the store settings:
   document.documentElement.style.setProperty('--color-brand', settings.brandColor)
*/
~~~

**THIRD_PARTY_NOTICES.md for the repo root** ([source](https://github.com/markmead/hyperui/blob/bd3c26a53b55d9704669987dc20e10fadc1a9361/LICENSE))

~~~
# Third-party notices

Parts of the storefront are adapted from these projects.

## HyperUI
https://github.com/markmead/hyperui, commit bd3c26a53b55d9704669987dc20e10fadc1a9361
Copyright (c) Mark Mead

## Heroicons (inline SVG icons)
https://github.com/tailwindlabs/heroicons
Copyright (c) Tailwind Labs, Inc.

## MIT License (applies to both)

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
~~~

## Still open

- What will this project do that minshop doesn't? minshop has no MCP tool for store settings, a search of its code finds no mention of WhatsApp, and its storefront is Astro, not React. Forking it or contributing to it may be cheaper than starting over.
- Merchants could pick a brand colour that makes white button text unreadable. Someone needs to decide whether to check contrast when the colour is saved.
- Which licence covers Flowbite's free Blocks? flowbite.com returned HTTP 429 on every attempt.
- I read the Tailwind Plus, Flaticon and Flowbite docs licences from archived copies dated August to December 2026, because the live pages blocked access or needed a login. Recheck them before relying on the wording.
- Where did the photos bundled in QuickCart and bbulakh come from? Neither repo says, and the files carry no ownership data that I could find.
- Is ecomcn's outage temporary? Its site returned HTTP 402 each time I checked on 27 December 2026.
- HyperUI's own accessibility audit says it hasn't been tested with a real screen reader, so the finished storefront still needs that test.
