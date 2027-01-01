import { exportDemos } from './demo/export.mjs';
import { cp, mkdir, rm } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const output = new URL('dist/', root);
await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const path of ['site.js', 'style.css', 'assets']) {
  await cp(new URL(path, root), new URL(path, output), { recursive: true });
}

// Keep the licence notices with the standalone website, including the theme fonts.
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  await cp(file, new URL('assets/' + file + '.txt', output));
}
await exportDemos();
