import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getConfig } from '../../../../config';
import { getPageByPublicId, deletePage } from '../../../../features/pages/db';
import { parsePageForm } from '../../../../features/pages/form';
import { savePage, saveWarning } from '../../../../features/pages/save';
import { parsePublicId } from '../../../../features/ids/publicId';
import { CACHE_TAG } from '../../../../features/cache/tags';
import { purgeCacheTags } from '../../../../features/cache/purge';

export const prerender = false;

// POST /api/admin/pages/:id — save, or delete when `_action=delete`.
// :id is the page_ public ID; numeric row ids are not accepted.
export const POST: APIRoute = async ({ request, params, redirect }) => {
  const publicId = parsePublicId(params.id, 'page');
  const existing = publicId ? await getPageByPublicId(env.DB, publicId) : null;
  if (!existing) return new Response('Not found', { status: 404 });

  const form = await request.formData();

  if (String(form.get('_action')) === 'delete') {
    // Drops the page and its media associations. The files stay in the library.
    await deletePage(env.DB, existing.id);
    await purgeCacheTags([CACHE_TAG.shell]);
    return redirect('/admin/pages', 303);
  }

  const back = (query: string) => redirect(`/admin/pages/${publicId}/edit${query}`, 303);

  const parsed = parsePageForm(form);
  if ('error' in parsed) return back(`?error=${encodeURIComponent(parsed.error)}`);

  const result = await savePage(env.DB, existing, parsed.data, {
    baseUrl: getConfig().images.baseUrl,
  });

  await purgeCacheTags([CACHE_TAG.shell]);
  const warning = saveWarning(result);
  return back(warning ? `?warning=${encodeURIComponent(warning)}` : '?saved=1');
};
