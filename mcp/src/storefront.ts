import type { OperationName, OperatorInputs } from '../../src/features/operator/contract';
import { failure, result } from './results';

/**
 * Runs an operator tool inside the storefront Worker, beside Admin, so it follows
 * Admin's rules and clears the storefront's cache. See
 * src/features/operator/service.ts for the other end.
 */
export async function runInStorefront<Name extends OperationName>(
  env: Env,
  name: Name,
  input: OperatorInputs[Name],
) {
  if (!env.STOREFRONT) {
    return failure(
      'This MCP server is not linked to the store yet. Add the STOREFRONT service binding from ' +
        'mcp/wrangler.template.jsonc to its Wrangler config and deploy it again.',
    );
  }
  const outcome = await env.STOREFRONT.run(name, input, env.STOREFRONT_URL ?? null);
  return outcome.ok ? result(outcome.data) : failure(outcome.error);
}
