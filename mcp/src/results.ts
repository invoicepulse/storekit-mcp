// Every tool result is a projected DTO, so a numeric row ID, foreign key, or
// internal snapshot can never leak into MCP output. External `id` is always the
// prefixed public ID (prod_/ord_/rfnd_…). Input is resolved the same way at the
// boundary: numeric row IDs are rejected outright, never looked up.

/** Wrap any value as an MCP text result. */
export function result(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: typeof data === 'string' ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

/**
 * A row reaching MCP output without its public ID is a deploy-order bug (the
 * backfill must run before cutover) — fail loudly rather than leak the row ID.
 */
export function requirePublicId(publicId: string | null, rowId: number, kind: string): string {
  // The error string is boundary output too — never include the numeric row id.
  void rowId;
  if (!publicId) throw new Error(`a ${kind} row has no public_id — run the backfill`);
  return publicId;
}

/** A result the assistant should read as "that did not work", with the reason. */
export function failure(message: string) {
  return { ...result(message), isError: true };
}
