# The store currency is a setting that locks with the first product

minshop set the currency in source code, so changing it meant editing a file and deploying again. It is now one row in the settings table, chosen in the setup wizard or in Admin → Settings. A price is stored as a bare integer, and only the currency says what it means: 1000 is $10.00, ¥1,000 or KWD 1.000. So the currency can change only while the store has no products, no orders and no checkout in progress. Demo orders do not count: they move no money, and any visitor can place one.

Amounts are kept in the units of Stripe's `amount`, on our own table of decimal places in `src/money.ts`. The alternative, `Intl.NumberFormat`, takes its decimals from the runtime's ICU data. Node 22 says that rupiah, forint, Colombian pesos and eleven other currencies have none, while Stripe expects two, so a 50,000 rupiah product would be charged as 500. ICU data also changes between releases, which would silently rescale every stored price.

## Considered options

- **Keep it at build time.** No lock needed, but a merchant would need a terminal to sell in anything but dollars.
- **Convert prices when the currency changes.** Exchange rates move, and a converted price is rarely the one a merchant wants. A wrong conversion would charge real shoppers.
- **Store each currency's natural units and convert in the Stripe adapter.** Króna and Ugandan shilling amounts would be simpler to read, but every payment, webhook and refund would need the conversion, and one missed place is a factor of 100.

## Consequences

- The check and the write are one SQL statement, and `createProduct` checks the currency in its own insert. A product cannot slip in while the currency is changing.
- An order keeps the currency it was paid in. Revenue totals count only orders in the store currency, because adding yen to dollars means nothing.
- Prices round to a step Stripe accepts: 0.010 in the five three-decimal currencies, whole units in króna and Ugandan shilling.
- Demo products lock the currency like any others. A merchant who loads them and then wants another currency has to delete them first.
- There is no upgrade step for a store that set its currency in source code, because none has been published with this code. Moving a minshop store that sells in another currency here means writing its `currency` setting before the new version goes live, or its prices would read as dollars.
- Saved shipping rates keep the number the merchant typed: 5.00 USD becomes 5.000 KWD. Admin asks them to check the rates.
- Code reads the currency from the request's settings, or from D1. There is no default to fall back on when that read fails: an error page is better than dollar prices in a yen store.
