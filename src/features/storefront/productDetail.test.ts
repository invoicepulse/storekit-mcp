import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { D1Database } from '@cloudflare/workers-types';

const rows = {
  product: {
    id: 42,
    public_id: 'prod_k7m2qx8vn6',
    name: 'Sample Tee',
    slug: 'sample-tee',
    description: 'Intro text.\n\n## + Product details\n\nSpecs.\n\n## + Care & use\n\nHandwash.' as
      string | null,
    price_cents: 2400,
    currency: 'usd',
    image_key: 'media/tee.jpg',
    stock: 7,
    active: 1,
    variant_label: 'Size',
    weight_grams: null,
    requires_shipping: 1,
    related_ids: null,
    created_at: '2026-01-01T00:00:00Z',
  } as Record<string, unknown>,
  variants: [] as Array<Record<string, unknown>>,
  extras: [] as Array<Record<string, unknown>>,
  images: [] as Array<Record<string, unknown>>,
};

vi.mock('../products/db', () => ({
  getProductBySlug: vi.fn(async () => rows.product),
  listProductImages: vi.fn(async () => rows.images),
}));
vi.mock('../products/variants', () => ({
  listVariants: vi.fn(async () => rows.variants),
  listExtras: vi.fn(async () => rows.extras),
}));
vi.mock('../categories/db', () => ({
  categoriesForProduct: vi.fn(async () => []),
  relatedProducts: vi.fn(async () => []),
}));
vi.mock('../search', () => ({
  getRelatedStored: vi.fn(async () => []),
  storeRelatedIds: vi.fn(async () => undefined),
}));
vi.mock('../payments', () => ({
  enabledMethods: vi.fn(() => []),
}));

const { loadProductDetail } = await import('./productDetail');

const load = () =>
  loadProductDetail({} as D1Database, {
    slug: 'sample-tee',
    searchParams: new URLSearchParams(),
    settings: undefined,
    imageBaseUrl: 'https://images.example.com',
    delivery: undefined,
    currency: 'usd',
    origin: 'https://shop.example.com',
    pathname: '/products/sample-tee',
  });

beforeEach(() => {
  rows.product = {
    ...rows.product,
    description: 'Intro text.\n\n## + Product details\n\nSpecs.\n\n## + Care & use\n\nHandwash.',
  };
});

describe('loadProductDetail description disclosures', () => {
  it('renders `## +` sections as native disclosures in the real product model', async () => {
    const loaded = await load();
    if (loaded.status !== 'ok') throw new Error('expected ok');

    const html = loaded.model.descriptionHtml ?? '';
    expect(html).toContain('<p>Intro text.</p>');
    expect(html).toContain('<summary>Product details</summary>');
    expect(html).toContain('<summary>Care &amp; use</summary>');
    expect(html.match(/<details class="product-disclosure">/g) ?? []).toHaveLength(2);
    // Raw source and `+` markers never leak into meta or structured data.
    expect(loaded.model.description).toContain('## + Product details');
    expect(loaded.seo.description).toBe('Intro text. Product details Specs. Care & use Handwash.');
    expect(JSON.parse(loaded.seo.jsonLd).description).toBe(
      'Intro text. Product details Specs. Care & use Handwash.',
    );
  });

  it('keeps ordinary product Markdown as headings and escapes HTML', async () => {
    rows.product = {
      ...rows.product,
      description: 'Plain intro.\n\n## Details\n\n- Cotton\n\n<script>alert(1)</script>',
    };
    const loaded = await load();
    if (loaded.status !== 'ok') throw new Error('expected ok');

    const html = loaded.model.descriptionHtml ?? '';
    expect(html).toContain('<h2>Details</h2>');
    expect(html).toContain('<li>Cotton</li>');
    expect(html).not.toContain('<details');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
