import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN_ID, DESIGNS } from '../../src/features/design/designs';

const files = Object.keys(import.meta.glob('../../src/themes/*/*'));
const folders = [...new Set(files.map((file) => file.split('/').at(-2)))].sort();

describe('the list of designs', () => {
  it('matches the folders in src/themes', () => {
    // A folder missing from the list can never be chosen; a listed design with no
    // folder breaks the storefront the moment a merchant picks it.
    expect(DESIGNS.map((design) => design.id).sort()).toEqual(folders);
  });

  it('contains the default design', () => {
    expect(DESIGNS.map((design) => design.id)).toContain(DEFAULT_DESIGN_ID);
  });

  it('gives each design its own name and description', () => {
    expect(new Set(DESIGNS.map((design) => design.name)).size).toBe(DESIGNS.length);
    for (const design of DESIGNS) expect(design.description.length, design.id).toBeGreaterThan(20);
  });
});

describe.each(DESIGNS.map((design) => design.id))('the design "%s"', (id) => {
  it.each([
    'Header.astro',
    'Footer.astro',
    'ProductCard.astro',
    'ProductGrid.astro',
    'Catalog.astro',
    'ProductDetail.astro',
    'ContentPage.astro',
    'tokens.css',
    'preview.svg',
  ])('has %s', (file) => {
    expect(files).toContain(`../../src/themes/${id}/${file}`);
  });
});
