/**
 * What the MCP Worker can ask the storefront to do.
 *
 * Types only, so the MCP Worker can import this without pulling in the
 * storefront. Each operation has the same name as its MCP tool. The MCP Worker
 * checks the shape of the input; the storefront applies the rules Admin applies.
 *
 * Money is integer minor units in the store currency and weight is grams. `id`
 * is a prefixed public ID; products, categories and pages also accept a slug.
 */

/** An image the MCP Worker has already downloaded or decoded, and checked. */
export interface OperatorFile {
  name: string;
  type: string;
  bytes: ArrayBuffer;
}

interface ProductInput {
  name: string;
  price_cents: number;
  description?: string | null;
  stock?: number;
  /** Only the store currency is accepted. Naming another one is an error. */
  currency?: string;
  /** false hides the product from the storefront. */
  active?: boolean;
  slug?: string;
  weight_grams?: number | null;
  requires_shipping?: boolean;
  /** Replaces the product's whole set of categories. */
  category_ids?: string[];
}

interface CategoryInput {
  name: string;
  slug?: string;
  /** null means top level. */
  parent_id?: string | null;
}

interface PageInput {
  title: string;
  body_markdown?: string;
  slug?: string;
  layout?: string;
  published?: boolean;
}

export type ShippingPricing =
  | { type: 'flat' | 'pickup'; amount_cents: number }
  | { type: 'weight'; bands: Array<{ up_to_grams: number | null; amount_cents: number }> };

export interface OperatorInputs {
  get_product: { id: string };
  create_product: ProductInput;
  update_product: { id: string } & Partial<ProductInput>;
  delete_product: { id: string };

  list_media: { limit: number; offset: number };
  upload_media: { file: OperatorFile };
  delete_media: { id: string };
  /** Exactly one of `media_id` and `file`. */
  add_product_image: { product_id: string; media_id?: string; file?: OperatorFile; alt?: string };
  /** `position` counts from 1. The image at position 1 is the main one. */
  update_product_image: {
    product_id: string;
    image_id: string;
    alt?: string | null;
    position?: number;
  };
  remove_product_image: { product_id: string; image_id: string };

  list_categories: Record<string, never>;
  create_category: CategoryInput;
  update_category: { id: string } & Partial<CategoryInput>;
  delete_category: { id: string };

  list_pages: Record<string, never>;
  get_page: { id: string };
  create_page: PageInput;
  update_page: { id: string } & Partial<PageInput>;
  delete_page: { id: string };

  get_menus: Record<string, never>;
  /** `target_id` is required for page, product and category, and refused otherwise. */
  add_menu_item: {
    menu: 'header' | 'footer';
    type: 'home' | 'catalog' | 'page' | 'product' | 'category';
    target_id?: string;
    label?: string;
  };
  /** `position` counts from 1. A null label goes back to the target's own name. */
  update_menu_item: { id: string; label?: string | null; position?: number };
  remove_menu_item: { id: string };

  get_store_settings: Record<string, never>;
  set_store_currency: { currency: string };
  /** Only the settings passed change. null clears the ones that can be cleared. */
  update_store_settings: {
    store_name?: string | null;
    time_zone?: string;
    weight_unit?: 'g' | 'kg' | 'oz' | 'lb';
    design?: string;
    logo_media_id?: string | null;
    /** 'catalog', 'showcase', a page_… ID or a prod_… ID. */
    home_page?: string;
    announcement?: string | null;
    announcement_link?: string | null;
    cart_enabled?: boolean;
    buy_now_enabled?: boolean;
    discounts_enabled?: boolean;
    tax_enabled?: boolean;
    accounts_enabled?: boolean;
    image_optimize?: boolean;
    image_delivery?: 'original' | 'cloudflare';
    search_provider?: 'keyword' | 'semantic';
  };

  get_shipping: Record<string, never>;
  update_shipping: { enabled?: boolean; package_weight_grams?: number };
  create_shipping_zone: {
    name: string;
    countries: string[];
    rates: Array<{ label: string; pricing: ShippingPricing }>;
    free_over_cents?: number | null;
  };
  update_shipping_zone: {
    name: string;
    new_name?: string;
    countries?: string[];
    free_over_cents?: number | null;
  };
  delete_shipping_zone: { name: string };
  /** Adds the rate, or updates the one with this label. */
  save_shipping_rate: {
    zone: string;
    label: string;
    new_label?: string;
    pricing: ShippingPricing;
  };
  delete_shipping_rate: { zone: string; label: string };

  fulfill_order: { id: string; carrier?: string; tracking_number?: string };
}

export type OperationName = keyof OperatorInputs;

export type OperatorResult = { ok: true; data: unknown } | { ok: false; error: string };

/** The storefront's internal entrypoint, as the MCP Worker's STOREFRONT binding sees it. */
export interface OperatorApi {
  run<Name extends OperationName>(
    name: Name,
    input: OperatorInputs[Name],
    /** The store's public address, for links in results. */
    storeUrl: string | null,
  ): Promise<OperatorResult>;
}
