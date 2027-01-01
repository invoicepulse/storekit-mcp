import themeConfig from '../../../theme.config.json' with { type: 'json' };

/**
 * The storefront designs a merchant can choose from, in the order Admin lists them.
 *
 * An `id` is a folder in src/themes/, and it is what the `design` setting stores,
 * so renaming one strands every store that picked it. This module is plain data
 * with no Vite-only imports, so the MCP Worker can share it.
 */
export interface Design {
  id: string;
  name: string;
  /** One sentence for a shop owner: the look, and which shops it suits. */
  description: string;
}

export const DESIGNS: readonly Design[] = [
  {
    id: 'default',
    name: 'Classic',
    description: 'Warm paper, serif headings and thin lines. A calm look that suits most shops.',
  },
  {
    id: 'studio',
    name: 'Studio',
    description: 'Near-black and led by large images, like a gallery. For art, prints and one-off pieces.',
  },
  {
    id: 'market',
    name: 'Market',
    description: 'Compact and practical, with many products on screen. For large catalogues and supplies.',
  },
  {
    id: 'corner',
    name: 'Corner',
    description: 'Clean white with green buttons and a category sidebar. For general stores with several kinds of products.',
  },
  {
    id: 'runway',
    name: 'Runway',
    description: 'Tall photos edge to edge in black and white, with poster-size headlines. For clothing, shoes and accessories.',
  },
  {
    id: 'lab',
    name: 'Lab',
    description: 'Each product on its own soft tile, with large type on cool grey. For gadgets, audio and computer gear.',
  },
  {
    id: 'stillwell',
    name: 'Stillwell',
    description: 'A featured photograph, flowing serif headlines and an ivory background for lifestyle shops.',
  },
  {
    id: 'tutti',
    name: 'Dotparade',
    description: 'Illustrated category links and bright colour bands for gift shops and mixed collections.',
  },
  {
    id: 'pantry',
    name: 'Pantry',
    description: 'Oat and paprika colours, rounded product cards and category links for food and craft shops.',
  },
  {
    id: 'bloom',
    name: 'Bloom',
    description: 'Soft botanical colours and airy product pages for wellness and personal care.',
  },
  {
    id: 'terrain',
    name: 'Terrain',
    description: 'Pine green, signal orange and structured product cards for outdoor gear.',
  },
  {
    id: 'paperhouse',
    name: 'Paperhouse',
    description: 'Warm paper, fine rules and book typography for stationery and leather goods.',
  },
  {
    id: 'gallery',
    name: 'Gallery',
    description: 'Matted photographs and a numbered collection index for art and print shops.',
  },
  {
    id: 'singular',
    name: 'Singular',
    description: 'A large product spotlight and a compact catalog for shops with a small range.',
  },
];

/** Shown until the merchant picks a design, and whenever the saved one is unknown.
 *  The build refuses to start if this names a design that does not exist. */
export const DEFAULT_DESIGN_ID: string = themeConfig.theme.trim();

export function isDesignId(value: unknown): value is string {
  return DESIGNS.some((design) => design.id === value);
}

/** The saved setting as a design this build really has. */
export function resolveDesignId(saved: string | null | undefined): string {
  return isDesignId(saved) ? saved : DEFAULT_DESIGN_ID;
}
