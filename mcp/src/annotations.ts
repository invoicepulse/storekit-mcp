import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';

/**
 * What a client is told about a tool before it runs. Clients use this to decide
 * when to ask the merchant first, so every tool sets it explicitly: left out, the
 * spec's defaults call a plain read a destructive write.
 */
export const READ: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };

/** Adds something new. Calling it twice adds two. */
export const CREATE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

/** Changes something that exists. Calling it twice is the same as once. */
export const UPDATE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/** Removes one named item for good. */
export const DELETE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
};
