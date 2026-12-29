import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { MAX_TOOL_INPUT_ELEMENTS, newServer } from './server';

async function withMeasureTool(run: (client: Client, handler: ReturnType<typeof vi.fn>) => Promise<void>) {
  const server = newServer();
  const handler = vi.fn(({ payload }: { payload: unknown }) => ({
    content: [{ type: 'text' as const, text: String((payload as { length: number }).length) }],
  }));
  server.registerTool('measure', { inputSchema: z.object({ payload: z.any() }) }, handler);
  const client = new Client({ name: 'input-limit-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    await run(client, handler);
  } finally {
    await Promise.all([client.close(), server.close()]);
  }
}

it('accepts tool input at the configured element limit', async () => {
  await withMeasureTool(async (client, handler) => {
    const result = await client.callTool({
      name: 'measure',
      arguments: { payload: Array(MAX_TOOL_INPUT_ELEMENTS - 1).fill(null) },
    });
    expect(result.content[0]).toMatchObject({ type: 'text', text: String(MAX_TOOL_INPUT_ELEMENTS - 1) });
    expect(handler).toHaveBeenCalledOnce();
  });
});

it('rejects tool input above the element limit before running its handler', async () => {
  await withMeasureTool(async (client, handler) => {
    const result = await client.callTool({
      name: 'measure',
      arguments: { payload: Array(MAX_TOOL_INPUT_ELEMENTS).fill(null) },
    });
    expect(result).toMatchObject({ isError: true });
    expect(result.content[0]).toMatchObject({
      type: 'text',
      text: `MCP error -32602: Invalid arguments for tool measure: arguments contain more than the maximum of ${MAX_TOOL_INPUT_ELEMENTS} elements`,
    });
    expect(handler).not.toHaveBeenCalled();
  });
});

it('does not count maximum-size base64 characters as structural input elements', async () => {
  await withMeasureTool(async (client, handler) => {
    // Base64 for 2.5 MiB of decoded image bytes, including the final quantum.
    const payload = 'A'.repeat(Math.ceil((2.5 * 1024 * 1024) / 3) * 4);
    const result = await client.callTool({ name: 'measure', arguments: { payload } });
    expect(result.content[0]).toMatchObject({ type: 'text', text: String(payload.length) });
    expect(handler).toHaveBeenCalledOnce();
  });
});
