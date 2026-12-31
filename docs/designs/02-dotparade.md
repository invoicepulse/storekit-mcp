# 02 — Dotparade

Read the [shared workflow](README.md). [BAGGU](https://www.baggu.com/) and [WooCommerce Purple](https://woocommerce.com/products/purple/) are references for collection discovery and product presentation. The illustrations, flower motif and visual identity are original.

The first catalog page places a colourful index of merchant categories beside the newest product. On phones, the featured image comes first, followed by large touch targets. Each category link uses an illustration and a text label. Product names and prices stay visible on coloured captions. The product page pairs a large gallery with a pink purchase panel and gives the existing cart and express actions different visual weights.

Use the merchant's real categories, linked controls and available options. Avoid filters, reviews and variant swatches that the catalog model cannot supply. The demo images come from the existing optional catalog.

## Desktop and phone

These captures use a disposable USD demo store with three merchant navigation links and the Merino Wool Beanie listed first. Only the fixture's ordering was changed. The screenshots show the opening sections of each page.

| Page | Desktop | Phone |
| --- | --- | --- |
| home | ![Desktop home](dotparade/home-desktop.webp) | ![Phone home](dotparade/home-phone.webp) |
| category | ![Desktop category](dotparade/category-desktop.webp) | ![Phone category](dotparade/category-phone.webp) |
| product | ![Desktop product](dotparade/product-desktop.webp) | ![Phone product](dotparade/product-phone.webp) |

[Full-width README preview](dotparade/preview.webp)

## Browser regression checks

Use an isolated demo store with external payments and email blocked. Configure three header links, a product with a long title, two priced variants, a sold-out option and a priced extra.

1. At 360 and 390 px, Tab through the logo, menu, search and cart. Check that focus moves left to right, is visible and never scrolls the page sideways. Open the menu with Enter, follow a link and close the menu with Escape. Repeat with no links and check that the empty menu is absent.
2. At phone and desktop widths, check that purchase controls precede description links in both reading and visual order. Change the variant and extra, verify the price and ensure the sold-out option cannot be selected.
3. Add the selected item to the cart. Verify the drawer's quantity, variant, extra and amount. Close with Escape and reopen from the header. Check the product, category, search and empty results pages for horizontal overflow.
4. Run the built Worker test in `test/integration/flagship-designs.mjs` for switching, sparse catalogs, the two-item hero and a demo order through the rendered Buy now and payment forms.
