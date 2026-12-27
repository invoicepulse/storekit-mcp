import { Miniflare } from 'miniflare';

/** An empty Worker with one throwaway in-memory D1 database, bound as DB. */
export function createD1Worker() {
  const contents = 'export default { fetch() { return new Response("ok") } }';
  return new Miniflare({
    workers: [
      {
        config: {
          name: 'd1-test',
          compatibilityDate: '2026-07-20',
          manifest: { mainModule: 'index.mjs', modules: { 'index.mjs': { type: 'esm', contents } } },
          env: { DB: { type: 'd1', id: 'DB' } },
        },
      },
    ],
  });
}
