import manifest from '../../../docs/demo-assets.json' with { type: 'json' };

/** The runtime view of the verified photography and product-copy manifest. */
export interface DemoProductImage {
  slug: string;
  alt: string;
}

export const DEMO_PRODUCT_IMAGES: readonly DemoProductImage[] = manifest.products;
export const DEMO_IMAGE_SIZE = 1200;
