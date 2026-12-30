# StoreKit MCP project website

This static site has no package dependencies or merchant bindings. From the repository root, run `node website/build.mjs` with Node 22. Open `website/dist/index.html` directly in a browser. The same relative paths work under a subdirectory. You can also open `website/index.html` without building.

For a preview, check all six designs, open a screenshot with Enter, close with Escape, and follow the guide links. At phone widths the gallery uses separate mobile captures. The Field Supply screenshots come from the built storefront with the optional demo catalog. The Lab announcement recreates the [tested workflow](../docs/research/task8-fresh-deployment.md) with illustrative wording. See [credits](../THIRD_PARTY_NOTICES.md).

## Deployment

Confirm the domain and any hosting charges with the maintainer before launch. Create a separate static hosting project with the repository root as its working directory, build command `node website/build.mjs` and output directory `website/dist`. For manual hosting, upload only the contents of that directory. Serve index.html as the directory index over HTTPS. Check the preview at narrow and wide widths before attaching the approved domain.

No storefront provisioning, Worker deployment, account keys, database or storage bindings are needed. To roll back, republish the previous static build.
