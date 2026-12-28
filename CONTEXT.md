# Storefront MCP toolkit

An online store that a merchant deploys to their own Cloudflare account and runs by talking to an AI assistant.

## Language

**Design**:
A complete look for the storefront: layout, type and colours. The merchant picks one of several and can switch at any time without touching products, pages or settings. Code and folders inherited from minshop call it a "theme".
_Avoid_: Theme, template, skin (in anything a merchant or shopper reads)

**Default design**:
The design shoppers see until the merchant picks one, and whenever the picked one no longer exists.
_Avoid_: Fallback theme, base theme

**Store currency**:
The one currency every price in the store is in. The merchant picks it once; it locks when the store has products or orders.
_Avoid_: Default currency, base currency

**Order currency**:
The currency an order was paid in. It belongs to the order and never changes, whatever the store currency is.

**Minor units**:
How amounts are stored: a whole number in the smallest unit Stripe counts for that currency. $19.99 is 1999, ¥1,000 is 1000, KWD 5.120 is 5120. Column and field names inherited from minshop say "cents" for every currency.
_Avoid_: Cents (when the currency is not one that has cents)

**Operator**:
Whoever uses the MCP server with the store's token: the merchant, or an assistant acting for them. An operator can do most of what Admin can.
_Avoid_: Admin user, owner

**Buyer**:
Whoever uses the MCP server without the token. A buyer can browse and check out, like any shopper.
_Avoid_: Visitor, guest, public user

**Operation**:
One change or lookup an operator asks for, run inside the storefront with Admin's rules. Every operation is one MCP tool with the same name.
_Avoid_: Command, action
