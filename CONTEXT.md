# Storefront MCP toolkit

An online store that a merchant deploys to their own Cloudflare account and runs by talking to an AI assistant.

## Language

**Store currency**:
The one currency every price in the store is in. The merchant picks it once; it locks when the store has products or orders.
_Avoid_: Default currency, base currency

**Order currency**:
The currency an order was paid in. It belongs to the order and never changes, whatever the store currency is.

**Minor units**:
How amounts are stored: a whole number in the smallest unit Stripe counts for that currency. $19.99 is 1999, ¥1,000 is 1000, KWD 5.120 is 5120. Column and field names inherited from minshop say "cents" for every currency.
_Avoid_: Cents (when the currency is not one that has cents)
