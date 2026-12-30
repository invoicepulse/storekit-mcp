---
name: storekit-setup
description: Set up a self-hosted StoreKit MCP store in the merchant's Cloudflare account, connect an assistant over MCP, or verify the connection with a no-charge demo order.
---

# Set up StoreKit MCP

Use the checkout's [Cloudflare quick start](../../../README.md#quick-start-cloudflare-free-plan) and [assistant connection guide](../../../README.md#connect-an-ai-assistant) for commands and requirements. Work through the requested stages. If the store is already deployed, start by checking its existing storefront and MCP URLs.

## Deploy and connect

1. Confirm the intended Cloudflare account and a unique instance slug before provisioning real resources. Have the merchant complete Wrangler sign-in directly. Use the README's storefront provisioning script, then deploy the MCP Worker in the same account using the same slug and D1 database. If first-time R2 activation asks for billing details, pause so the merchant can decide whether to proceed.
2. Between those deployments, have the merchant complete the storefront's `/admin/setup` wizard directly using the credential in `.instances/<slug>.setup-token`. Choose the store currency before adding products. Offer the demo catalog for a test store and explain that the sample products lock the currency. Keep the credential file private for recovery.
3. Connect the assistant to the MCP Worker's HTTPS `/mcp` endpoint using Streamable HTTP. Use the client's private configuration for the operator bearer token and omit authentication for buyer-only access. Keep the operator token, setup token and password out of chat, logs and tracked files. If the client requires a restart or workspace trust to load the connection, do that before testing it.
4. Verify the connection with `browse_products`. For operator access, also call `get_store_settings` and check the store name and currency against the intended storefront. If only buyer tools appear when operator access was intended, check the endpoint and private token configuration before trying any writes.

## Place a no-charge demo order

- Use an intended test store and synthetic customer details. A demo order still creates a record and can reduce stock. Use an in-stock item from `browse_products` or `get_product_details`, and include a valid variant when required. If the store is empty, ask which test product to use or create.
- Check `payment_methods` for `demo`. If unavailable, stop and have the merchant check the payment settings in Admin. Explicitly pass `method: "demo"` to `create_checkout`, with one item and its `quantity`. For physical products, pass `ship_to` with synthetic values for `email`, `name`, `line1`, `city`, `postal` and `country` (a two-letter code), plus `state` where required. Choose a destination the store serves. Keep the demo on this rail throughout.
- Open the returned `checkout_url` and approve the simulated payment on the demo page, or hand that page to the merchant if browser access is unavailable. Use the returned `order_status_url` or pass its token to `check_order_status` after approval. A checkout URL alone only proves that checkout started. Confirm paid demo status and the expected item and quantity. If operator access is available, verify the order by its public order ID with `get_order`.
- Report the storefront and MCP URLs, the verified access tier, the public order ID and the observed demo status. Keep the private order-status link and buyer details out of shared reports. If approval is still pending, say so.
