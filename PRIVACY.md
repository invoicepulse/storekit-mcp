# Privacy

StoreKit MCP is self-hosted software. Each deployment stores its merchant, catalog, order and customer data in the merchant's own Cloudflare account and configured services. The merchant operating that deployment controls the data and is responsible for its privacy notices, retention, deletion and legal obligations.

## Deployment data

- Cloudflare Workers, D1, R2 and optional KV, Vectorize and Access features process or store deployment data under the merchant's Cloudflare settings.
- Payment, email, shipping and other providers receive the data needed for the integrations the merchant enables. Their own privacy terms apply.
- Product and content images fetched from a URL cause the storefront Worker to request the merchant- or operator-supplied public address.
- The optional demo catalog and checkout use bundled demo content and synthetic orders. Do not reuse real customer records in a demo deployment.

## Project contributions

Do not include real customer or merchant records, credentials, private addresses or other personal data in public issues, pull requests, screenshots or test fixtures. Redact sensitive values from logs and vulnerability reports; do not publish exploitable details in a public issue. See [SECURITY.md](SECURITY.md) for private vulnerability reporting.

This document describes the repository's contribution expectations and deployment architecture. It is not a merchant privacy policy for an individual store.
