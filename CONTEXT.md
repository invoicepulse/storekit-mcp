# Storefront MCP toolkit

An online store that a merchant deploys to their own Cloudflare account and runs by talking to an AI assistant.

## Language

**Operator**:
Whoever uses the MCP server with the store's token: the merchant, or an assistant acting for them. An operator can do most of what Admin can.
_Avoid_: Admin user, owner

**Buyer**:
Whoever uses the MCP server without the token. A buyer can browse and check out, like any shopper.
_Avoid_: Visitor, guest, public user

**Operation**:
One change or lookup an operator asks for, run inside the storefront with Admin's rules. Every operation is one MCP tool with the same name.
_Avoid_: Command, action
