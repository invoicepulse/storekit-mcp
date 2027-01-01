import { cp, mkdir, rm } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const output = new URL('dist/', root);
await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const path of ['index.html', 'site.js', 'style.css', 'assets']) {
  await cp(new URL(path, root), new URL(path, output), { recursive: true });
}

import { exportDemos } from './demo/export.mjs';
await exportDemos();
