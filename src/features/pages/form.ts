import { normalizePageLayout, type PageLayout } from './layouts.ts';

export const MAX_TITLE = 120;
export const MAX_BODY = 100_000;

export interface PageFields {
  title: string;
  /** Raw slug as typed; '' means "derive it from the title". */
  slug: string;
  body_markdown: string;
  published: number;
  /** Always a known preset — unknown submissions fall back to the default. */
  layout: PageLayout;
}

/**
 * What is wrong with a page's title or body, or null when both are fine. Shared
 * by the Admin form and the MCP tools. Pass the title already trimmed.
 */
export function pageTextError(title: string, body: string): string | null {
  if (!title) return 'Title is required.';
  if (title.length > MAX_TITLE) return `Title must be ${MAX_TITLE} characters or fewer.`;
  if (body.length > MAX_BODY) {
    return `Page content must be ${MAX_BODY.toLocaleString()} characters or fewer.`;
  }
  return null;
}

/**
 * Parse and validate the page form. Returns either the fields or a single
 * user-facing message, matching parseProductForm's shape.
 */
export function parsePageForm(form: FormData): { data: PageFields } | { error: string } {
  const title = String(form.get('title') ?? '').trim();
  const body = String(form.get('body_markdown') ?? '');
  const error = pageTextError(title, body);
  if (error) return { error };

  return {
    data: {
      title,
      slug: String(form.get('slug') ?? '').trim(),
      body_markdown: body,
      // Checkbox: present = on. Any other truthy encoding ('1', 'true') also works.
      published: form.get('published') ? 1 : 0,
      layout: normalizePageLayout(form.get('layout')),
    },
  };
}
