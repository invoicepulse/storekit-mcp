import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

// Bound structural work before Zod validation. Strings (including base64 images)
// count as one value; this is deliberately not a request-body byte limit.
export const MAX_TOOL_INPUT_ELEMENTS = 10_000;

export const newServer = () =>
  new McpServer(
    { name: 'minshop', version: '2.1.0' },
    { maxToolInputElements: MAX_TOOL_INPUT_ELEMENTS },
  );
