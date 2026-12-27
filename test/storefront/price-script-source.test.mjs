import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// .mjs for the same reason as prose-source.test.mjs. The rendered-HTML checks cannot see
// this: the script only runs in a browser, where it replaces a correct price.
describe('product page price script', () => {
  const page = readFileSync('src/pages/products/[slug].astro', 'utf8');

  it('formats with money.ts, not with the decimals of the browser', () => {
    const script = page.split('<script>').find((part) => part.includes('data-price-display'));
    expect(script).toMatch(/import \{ formatMoney \} from '[./]+\/money'/);
    expect(script).not.toMatch(/Intl\.|toFixed|\/ ?100\b/);
  });
});
