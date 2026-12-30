---
name: storekit-manage
description: Make and verify routine product, storefront design, and order fulfillment changes in an existing StoreKit MCP store using its authenticated operator tools.
---

# Manage StoreKit MCP

Use the store's authenticated MCP connection for changes. Start with `get_store_settings` to identify the store and its currency. If only buyer tools are available, use the [assistant connection guide](../../../README.md#connect-an-ai-assistant) to restore operator access. Read the tool schemas exposed by the connected store and send only the fields needed for the requested change.

## Products

- Find existing products with `list_products` and resolve the exact item with `get_product` before changing it. Use `create_product` or `update_product` with the requested fields. Despite names such as `price_cents`, amounts use the store currency's minor units. For example, ¥500 is 500 minor units and KWD 5.000 is 5000.
- Use `add_product_image` for an authorized public HTTPS image or supplied image data. Read back with `get_product` or `list_media`, then check the product page and image if the product is public.
- To take a product off sale, set `active: false` with `update_product`. Use `delete_product` only for an explicitly requested permanent deletion of an identified product. Read the result back through MCP and check the buyer view or product URL for shopper-facing changes.

## Design

- Read the current design and available IDs with `get_store_settings`. Set only `design` with `update_store_settings`. Classic uses the ID `default`.
- Read back the saved design with `get_store_settings`, then reload the public storefront and confirm the design changed without a build or deploy.

## Orders

- Find the requested order with `list_orders` and inspect it with `get_order` using its public order ID. Verify payment and fulfillment state before changing it.
- Use `fulfill_order` when the merchant asks to mark the order fulfilled. It can notify the customer of a real shipment, so use only the actual carrier and tracking details provided for that order. For a rehearsal, verify that the order used demo payment before fulfilling it.
- Use `get_order` again to confirm the saved fulfillment state and any tracking details. Refunds, shipping labels, product variants, and payment credentials are handled in Admin.

If a mutation times out or returns an ambiguous result, read back before retrying. If a requested change is refused, report the reason and which part remains pending. Summarize what changed and what the readback or storefront confirmed, keeping customer details and credentials private.
