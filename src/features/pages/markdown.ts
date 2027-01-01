import MarkdownIt from 'markdown-it';
import type { MarkdownIt as MarkdownItInstance, Token } from 'markdown-it';
import { mediaUrl } from '../media/url.ts';

/**
 * Server-only Markdown renderer, shared by the storefront route and the admin
 * preview endpoint so the two cannot drift. It is never bundled for the browser:
 * the editor's Preview tab posts to /api/admin/pages/preview and renders what
 * this returns.
 *
 * `html: false` is the whole safety model. Raw HTML in a page body is escaped
 * rather than parsed, so an admin cannot inject a <script>, an iframe, or an
 * event handler — and neither can anyone who gets hold of an admin session.
 * markdown-it also validates link targets against its own scheme blocklist
 * (javascript:, vbscript:, file:, and data: except for images), so we do not
 * hand-roll URL filtering.
 */
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
  typographer: false,
});

/** Root-relative media reference the editor inserts: /images/<key>. */
const LOCAL_IMAGE_PREFIX = '/images/';

function localKeyFromSrc(src: string, baseUrl: string): string | null {
  if (src.startsWith(LOCAL_IMAGE_PREFIX)) {
    return src.slice(LOCAL_IMAGE_PREFIX.length) || null;
  }
  // Absolute form, in case a body was pasted from a store with IMAGE_BASE_URL
  // set. The editor only ever writes the root-relative form.
  if (baseUrl && src.startsWith(`${baseUrl}/`)) {
    return src.slice(baseUrl.length + 1) || null;
  }
  return null;
}

/**
 * Plain text of inline tokens, for an image's alt attribute.
 *
 * markdown-it's own renderInlineAsText skips `text_special`, which is what an
 * escaped character becomes — so `![Photo of \[blue shirt]` rendered
 * alt="Photo of blue shirt", quietly losing the bracket. The editor has to
 * escape brackets (a bare `[` turns the image into a link), so dropping them
 * here would mean alt text can never contain one.
 */
function inlineTextOf(tokens: Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === 'text' || token.type === 'text_special') return token.content;
      if (token.type === 'code_inline') return token.content;
      if (token.children?.length) return inlineTextOf(token.children);
      return '';
    })
    .join('');
}

export interface RenderOptions {
  /** config.images.baseUrl — lets page images use a custom image origin. */
  baseUrl?: string;
  /**
   * Emit `data-source-line` on block elements. Admin preview only — it lets a
   * click in the preview jump to the matching line in the editor. The public
   * page renders without it, so storefront HTML stays free of editor plumbing.
   */
  sourceMap?: boolean;
  /**
   * Pixel dimensions per media key, so each <img> can reserve its space.
   *
   * Without width/height an image has no intrinsic size and no aspect-ratio, so
   * it occupies only its alt-text line box until the bitmap arrives and then
   * jumps to full height — 181px of shift on a 242x209 page image. Keys absent
   * from the map simply render without the attributes, which is the old
   * behaviour, so a page mixing measured and unmeasured images still works.
   */
  dimensions?: Map<string, { width: number; height: number }>;
  /**
   * Product descriptions only: render top-level `## + Title` headings and the
   * body beneath each (up to the next top-level H1 or H2) as native
   * <details>/<summary> disclosures. Off by default so ordinary Markdown pages
   * and the admin preview render `## + Title` as an ordinary heading.
   */
  productSections?: boolean;
}

/**
 * Rewrite local image sources through mediaUrl() and mark body images as
 * lazy/async. Bodies are stored root-relative and portable; the origin is
 * applied at render time, so changing IMAGE_BASE_URL never requires a rewrite
 * of stored content.
 */
function installImageRule(
  instance: MarkdownItInstance,
  baseUrl: string,
  dimensions?: RenderOptions['dimensions'],
): void {
  instance.renderer.rules.image = (tokens, idx, options, _env, self) => {
    const token = tokens[idx];
    // attrGet is typed string | number since markdown-it 15; src is always a string.
    const src = String(token.attrGet('src') ?? '');
    const key = localKeyFromSrc(src, baseUrl);
    if (key) token.attrSet('src', mediaUrl(key, baseUrl));
    // markdown-it's DEFAULT image rule fills `alt` from the token's inline
    // children; overriding the rule means doing it here too. Without this every
    // image renders alt="" — the alt text an author typed is silently dropped.
    token.attrSet('alt', inlineTextOf(token.children ?? []));
    // Body images are below the fold by definition — the header logo is the
    // only image on the page that must not be lazy.
    token.attrSet('loading', 'lazy');
    token.attrSet('decoding', 'async');
    const size = key ? dimensions?.get(key) : undefined;
    if (size) {
      // Intrinsic size only. The CSS keeps `max-width: 100%; height: auto`, so
      // these reserve the right aspect ratio without pinning the rendered size.
      token.attrSet('width', String(size.width));
      token.attrSet('height', String(size.height));
    }
    // renderToken escapes attribute values, and alt text goes through the
    // default renderer, so neither can break out into markup.
    return self.renderToken(tokens, idx, options);
  };
}


/**
 * Opt-in product disclosures: a top-level ATX `## + Title` opens a native
 * `<details class="product-disclosure">` with `<summary>Title</summary>`,
 * holding the following blocks until the next top-level H1/H2 (or the end).
 *
 * Working on parsed block tokens — not raw lines — is what guarantees that
 * fenced/indented code blocks, blockquotes (`level > 0`), list items and
 * non-`+` headings keep their normal Markdown meaning. Content inside the
 * summary and body is still rendered by markdown-it with `html: false`, so
 * escaping, links and images behave identically to ordinary descriptions.
 * Native `<details>`/`<summary>` supplies keyboard and screen-reader state
 * with no client JS.
 */
function installProductSectionRule(instance: MarkdownItInstance): void {
  instance.core.ruler.push('product_disclosures', (state) => {
    const src = state.tokens;
    const out: Token[] = [];
    let i = 0;
    while (i < src.length) {
      const token = src[i];
      const inline = src[i + 1];
      if (
        token.type === 'heading_open' &&
        token.level === 0 &&
        token.tag === 'h2' &&
        token.markup === '##' &&
        inline?.type === 'inline' &&
        /^\+\s+\S/.test(inline.content)
      ) {
        let end = i + 3;
        while (end < src.length) {
          const t = src[end];
          if (t.type === 'heading_open' && t.level === 0 && (t.tag === 'h1' || t.tag === 'h2')) {
            break;
          }
          end += 1;
        }

        const detailsOpen = new state.Token('details_open', 'details', 1);
        detailsOpen.block = true;
        detailsOpen.map = token.map ? [token.map[0], token.map[1]] : null;
        detailsOpen.attrSet('class', 'product-disclosure');

        const summaryOpen = new state.Token('summary_open', 'summary', 1);
        summaryOpen.block = true;
        summaryOpen.map = token.map ? [token.map[0], token.map[1]] : null;

        inline.content = inline.content.replace(/^\+\s+/, '');
        const firstChild = inline.children?.[0];
        if (firstChild && firstChild.type === 'text') {
          firstChild.content = firstChild.content.replace(/^\+\s+/, '');
          if (firstChild.content === '') inline.children?.shift();
        }

        const summaryClose = new state.Token('summary_close', 'summary', -1);
        summaryClose.block = true;

        const detailsClose = new state.Token('details_close', 'details', -1);
        detailsClose.block = true;
        detailsClose.map = token.map ? [token.map[0], token.map[1]] : null;

        out.push(detailsOpen, summaryOpen, inline, summaryClose);
        for (let j = i + 3; j < end; j += 1) out.push(src[j]);
        out.push(detailsClose);
        i = end;
        continue;
      }
      out.push(token);
      i += 1;
    }
    state.tokens = out;
  });
}

export function renderProductDescription(
  markdown: string,
  options: RenderOptions = {},
): string {
  return renderMarkdown(markdown, { ...options, productSections: true });
}

export function renderMarkdown(markdown: string, options: RenderOptions = {}): string {
  const baseUrl = options.baseUrl ?? '';
  const instance = new MarkdownIt({
    html: false,
    linkify: true,
    breaks: false,
    typographer: false,
  });
  installImageRule(instance, baseUrl, options.dimensions);
  if (options.productSections) installProductSectionRule(instance);

  if (options.sourceMap) {
    // Block tokens carry `map: [startLine, endLine]`. Stamping the start line on
    // the opening tag is all the editor needs to map a click back to the source;
    // inline tokens have no map, so images inherit their block's line.
    const renderToken = instance.renderer.renderToken.bind(instance.renderer);
    instance.renderer.renderToken = (tokens, idx, opts) => {
      const token = tokens[idx];
      if (token.map && token.nesting !== -1) {
        token.attrSet('data-source-line', String(token.map[0] + 1));
        // Exclusive end line, so the editor knows the block's source extent and
        // can map a click INSIDE the text to a character offset rather than
        // selecting the whole line.
        token.attrSet('data-source-end', String(token.map[1] + 1));
      }
      return renderToken(tokens, idx, opts);
    };
  }

  return instance.render(markdown);
}

/**
 * Plain-text summary for <meta name="description">. Derived from parsed tokens
 * rather than the raw source, so `## Heading`, `**bold**`, and link syntax don't
 * leak punctuation into the description.
 */
export function markdownExcerpt(
  markdown: string,
  maxLength = 160,
  options: Pick<RenderOptions, 'productSections'> = {},
): string {
  const tokens = md.parse(markdown, {});
  const text = tokens
    .map((token, index) => ({ token, prev: tokens[index - 1] }))
    .filter(({ token }) => token.type === 'inline')
    .map(({ token, prev }) => {
      const value = (token.children ?? [])
        .filter((child) => child.type === 'text' || child.type === 'code_inline')
        .map((child) => child.content)
        .join('');
      if (
        options.productSections &&
        prev?.type === 'heading_open' &&
        prev.level === 0 &&
        prev.tag === 'h2'
      ) {
        return value.replace(/^\+\s+/, '');
      }
      return value;
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  // Cut on a word boundary so the summary doesn't end mid-word.
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLength / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * Every distinct media key the body references, discovered from parser tokens
 * rather than a regex — a regex would also match image syntax inside a fenced
 * code block, which renders as text and is not a real reference.
 *
 * External images and links are ignored: only objects served by this store can
 * be library associations.
 */
export function extractMediaKeys(markdown: string, options: RenderOptions = {}): string[] {
  const baseUrl = options.baseUrl ?? '';
  const keys = new Set<string>();
  const walk = (tokens: ReturnType<typeof md.parse>) => {
    for (const token of tokens) {
      if (token.type === 'image') {
        const key = localKeyFromSrc(String(token.attrGet('src') ?? ''), baseUrl);
        if (key) keys.add(key);
      }
      if (token.children?.length) walk(token.children);
    }
  };
  walk(md.parse(markdown, {}));
  // A Set keeps insertion order, so repeated references collapse to one entry
  // and page_media never gets a duplicate row.
  return [...keys];
}
