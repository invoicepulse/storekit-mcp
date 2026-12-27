# Operator tools run inside the storefront Worker

The MCP server is its own Worker. minshop gave it the store's database, and its two product tools wrote there directly, skipping some of Admin's rules and leaving old pages in the cache. Now that an assistant can change nearly everything, each operator tool must follow the same rules as Admin and show up in the storefront straight away. So the MCP Worker checks the token and the shape of the input, then calls an internal entrypoint of the storefront Worker, `OperatorService`, which runs the change with the same code Admin uses.

`OperatorService` has no web address. Only a Worker in the same Cloudflare account can reach it, through a service binding.

## Considered options

- **Let the MCP Worker keep writing to the database.** Fewer moving parts, but it cannot clear the storefront's cache: Cloudflare only lets an entrypoint clear its own. It also has no image store, search index, or view of which keys and bindings the storefront has, so it could not apply Admin's rules.
- **Have the MCP Worker call `/api/admin`.** Nothing new to build, but Admin would need a second way to sign in, on a public address.
- **Merge the two Workers.** The Agents SDK breaks the storefront's build when both share dependencies.

## Consequences

- The storefront must be deployed before the MCP Worker, in the same Cloudflare account. Without the link, operator tools say what is missing; browsing and buying still work.
- Each tier has its own session store and the token is checked on every request. Before this, whoever held an operator's session ID could use operator tools without the token.
- Payments, email, bot protection and every key can be read about but not changed over MCP. That is wider than the keys alone, because these settings decide where money and customer details go. A changed payment-node address, for example, would receive that node's key.
- Images from the web are downloaded by the MCP Worker, which holds no keys. It accepts only public HTTPS addresses and checks the file itself, because the address may come from text the assistant read somewhere.
- A new operator tool needs three things: an entry in `src/features/operator/contract.ts`, the operation beside it, and the tool in `mcp/src/tools/`. The type checker complains if the operation is missing, but not if the tool is, so give each one a check in `test/integration/mcp/`.
