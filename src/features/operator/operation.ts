import type { OperationName, OperatorInputs } from './contract';

/**
 * Something the assistant can fix, such as an unknown ID or a rule the store
 * applies. The message is shown as is, so keep row IDs and SQL out of it. Any
 * other error is logged and replaced with a generic message.
 */
export class OperatorError extends Error {}

export interface OperationContext {
  /** The store's public address, or null when the MCP Worker has none set. */
  storeUrl: string | null;
}

export interface Outcome {
  data: unknown;
  /** Cache tags to clear, matching what Admin clears for the same change. */
  purge?: string[];
}

/** One area's operations, checked against the contract. */
export type Operations<Names extends OperationName> = {
  [Name in Names]: (input: OperatorInputs[Name], context: OperationContext) => Promise<Outcome>;
};

/** A storefront link: absolute when the store's address is known, else the path. */
export function storeLink(context: OperationContext, path: string): string {
  if (!context.storeUrl) return path;
  try {
    return new URL(path, context.storeUrl).href;
  } catch {
    return path;
  }
}

/** A row's public ID. Every row has one once `npm run db:migrate` has been run. */
export function publicIdOf(row: { public_id: string | null }): string {
  if (!row.public_id) throw new Error('A row has no public_id. Run the backfill.');
  return row.public_id;
}

/** Unwrap a save that reports problems as `{ error }`. */
export function saved<Value extends object>(value: Value | { error: string }): Value {
  if ('error' in value) throw new OperatorError(value.error);
  return value;
}
