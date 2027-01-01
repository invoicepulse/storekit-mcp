import type { APIContext } from 'astro';
import type {
  CatalogPageModel,
  ContentPageModel,
  ProductCardModel,
  ProductDetailModel,
  ProductPurchaseModel,
  StorefrontShellModel,
} from '../storefront/models';
import { isDesignId, resolveDesignId } from './designs';

/** What every design implements: the files in src/themes/<id>/ and their props. */
export interface DesignTemplates {
  Header: (props: { model: StorefrontShellModel }) => unknown;
  Footer: (props: { model: StorefrontShellModel }) => unknown;
  ProductGrid: (props: { cards: ProductCardModel[] }) => unknown;
  Catalog: (props: { model: CatalogPageModel }) => unknown;
  ProductDetail: (props: { model: ProductDetailModel; purchase: ProductPurchaseModel }) => unknown;
  ContentPage: (props: { model: ContentPageModel }) => unknown;
}

// Every build carries every design, which is what lets a merchant switch without a
// rebuild. Templates are lazy, so a request evaluates only the active design's.
const templates = import.meta.glob('../../themes/*/*.astro', { import: 'default' });

// `?url` keeps each stylesheet a separate file that nothing links until the layout
// asks for it. A plain CSS import would put all of them on every page.
const stylesheets = import.meta.glob<string>('../../styles/themes/[a-z]*.css', {
  query: '?url',
  import: 'default',
  eager: true,
});

export interface ActiveDesign {
  id: string;
  /** URL of this design's own stylesheet, the only one the page should link. */
  stylesheet: string;
  template<K extends keyof DesignTemplates>(name: K): Promise<DesignTemplates[K]>;
}

/** The design to render this request with. Pass the `Astro` global. */
export function activeDesign({ locals, url }: Pick<APIContext, 'locals' | 'url'>): ActiveDesign {
  // `npm run dev` only: add ?design=<id> to look at a design without saving it.
  const requested = import.meta.env.DEV ? url.searchParams.get('design') : null;
  const id = isDesignId(requested) ? requested : resolveDesignId(locals.settings?.design);

  return {
    id,
    stylesheet: stylesheets[`../../styles/themes/${id}.css`],
    async template<K extends keyof DesignTemplates>(name: K) {
      const load = templates[`../../themes/${id}/${name}.astro`];
      if (!load) throw new Error(`The design "${id}" has no ${name}.astro.`);
      return (await load()) as DesignTemplates[K];
    },
  };
}

// A theme can reuse its catalog's opening spread on the featured homepage.
// Other designs inherit the shared opening styled with their own theme tokens.
type Opening = (props: {
  lead: ProductCardModel;
  model: Pick<CatalogPageModel, 'categories' | 'heading' | 'eyebrow'>;
}) => unknown;
export async function designOpening(id: string): Promise<Opening | null> {
  const load = templates[`../../themes/${id}/Opening.astro`];
  return load ? (await load()) as Opening : null;
}
