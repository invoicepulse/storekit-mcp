import { WorkerEntrypoint } from 'cloudflare:workers';
import type { OperationName, OperatorApi, OperatorInputs, OperatorResult } from './contract';
import { OperatorError, type OperationContext, type Outcome } from './operation';
import { operations } from './operations';

/**
 * The storefront's internal door for the MCP Worker. It runs each operator tool
 * here, beside Admin, because only this Worker has the image store, the search
 * index, the key vault and the page cache.
 *
 * It has no address of its own. Only a Worker in the same Cloudflare account can
 * reach it, through a service binding, so the check that matters is the MCP
 * Worker's: it calls this only for sessions opened with a valid MCP_TOKEN.
 */
export class OperatorService extends WorkerEntrypoint<Cloudflare.Env> implements OperatorApi {
  async run<Name extends OperationName>(
    name: Name,
    input: OperatorInputs[Name],
    storeUrl: string | null,
  ): Promise<OperatorResult> {
    if (!Object.hasOwn(operations, name)) {
      return { ok: false, error: `This store does not know the operation ${name}. Deploy the storefront again.` };
    }
    const operation = operations[name] as (
      input: OperatorInputs[Name],
      context: OperationContext,
    ) => Promise<Outcome>;

    let outcome: Outcome;
    try {
      outcome = await operation(input, { storeUrl });
    } catch (err) {
      if (err instanceof OperatorError) return { ok: false, error: err.message };
      console.error(
        JSON.stringify({
          event: 'operator_operation_failed',
          operation: name,
          message: err instanceof Error ? err.message : String(err),
        }),
      );
      return { ok: false, error: 'The store could not do that. Its Worker log has the reason.' };
    }

    if (outcome.purge?.length) await this.#purge(outcome.purge);
    return { ok: true, data: outcome.data };
  }

  /**
   * Cloudflare scopes a purge to the entrypoint that asks for it, and shoppers'
   * pages are cached by the default one. So hand the tags over to that one; see
   * src/worker.ts. The change is already saved, so a failure is only logged.
   */
  async #purge(tags: string[]): Promise<void> {
    try {
      const response = await this.ctx.exports
        .default({ props: { purgeTags: tags } })
        .fetch('https://storefront.internal/', { method: 'POST', cache: 'no-store' });
      if (!response.ok) throw new Error(`The default entrypoint answered ${response.status}.`);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'operator_purge_failed',
          tags,
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }
}
