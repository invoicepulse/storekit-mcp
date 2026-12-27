# Security policy

This store handles checkout, payment webhooks, and merchant credentials, so
security reports get priority over everything else.

## Reporting a vulnerability

Open this repository's **Security** tab on GitHub and choose **Report a
vulnerability**. That opens a private advisory only the maintainer can see.

Include a description, steps to reproduce, and the impact you believe it has.
Please don't open a public issue for anything exploitable, and don't test
against stores you don't own: run your own copy locally instead.

Most of this code comes from [minshop](https://github.com/ddyy/minshop). If the
problem is in minshop too, please also
[report it there](https://github.com/ddyy/minshop/security/advisories/new).

## Supported versions

The `main` branch. There are no releases yet.

## Scope notes

- Provider credentials (Stripe, Shippo, email, Lightning) are stored in D1
  encrypted under `SECRETS_KEK` and are write-only from Admin. Anything that
  lets them be read back is in scope and severe.
- The demo payment rail is intentionally fake and places test orders; that's
  a feature, not a finding.
- Vulnerabilities in upstream dependencies (Astro, wrangler, provider SDKs)
  are best reported upstream, but a note here is welcome if this store's usage
  makes them exploitable.
