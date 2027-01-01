import type { D1Database } from '@cloudflare/workers-types';
import { categoriesForProducts } from '../categories/db';
import { listProducts } from '../products/db';
import { addCacheTags, productCacheTags } from '../cache/tags';
import { markdownExcerpt } from '../pages/markdown';
import { buildProductCard, type StorefrontImageOptions } from './productCard';
import type { StorefrontLink, ProductCardModel } from './models';

interface Shelf extends StorefrontLink {
  cards: ProductCardModel[];
}

// Read one bounded set, then its memberships in a single query. These are
// previews of collections, never a claim about a collection's full size.
export async function featuredProducts(
  db: D1Database,
  headers: Headers,
  options: StorefrontImageOptions & { currency: string },
) {
  const products = await listProducts(db, 24, 0, 'created_at DESC, id DESC');
  addCacheTags(headers, productCacheTags(products.map((p) => p.public_id)));
  const memberships = await categoriesForProducts(
    db,
    products.map((p) => p.id),
  );
  const shelves = new Map<string, Shelf>();
  const cards = products.map((p, i) => {
    const card = buildProductCard(p, { ...options, priority: i === 0 });
    for (const category of memberships.get(p.id) ?? []) {
      const shelf = shelves.get(category.slug) ?? {
        text: category.name,
        href: '/categories/' + category.slug,
        cards: [] as ProductCardModel[],
      };
      // The lead image is already eager in the opening.
      if (shelf.cards.length < 4)
        shelf.cards.push({ ...card, image: { ...card.image, priority: false } });
      shelves.set(category.slug, shelf);
    }
    return card;
  });
  const excerpt = (index: number) =>
    markdownExcerpt((products[index]?.description ?? '').split(/^## /m)[0], 180);
  return {
    cards,
    shelves: [...shelves.values()].slice(0, 6),
    intro: excerpt(0),
    story: excerpt(5),
  };
}
