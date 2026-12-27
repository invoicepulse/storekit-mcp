import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { parseCategoryForm } from '../../../features/categories/form';
import { saveCategory } from '../../../features/categories/save';
import { CACHE_TAG } from '../../../features/cache/tags';
import { purgeCacheTags } from '../../../features/cache/purge';

export const prerender = false;

const fail = (msg: string) => `/admin/categories/new?error=${encodeURIComponent(msg)}`;

// POST /api/admin/categories — create a category, then redirect to the list.
export const POST: APIRoute = async ({ request, redirect }) => {
  const parsed = parseCategoryForm(await request.formData());
  if ('error' in parsed) return redirect(fail(parsed.error), 303);

  const { name, slugInput, parentPublicId } = parsed.data;
  const saved = await saveCategory(env.DB, { name, slug: slugInput, parentPublicId });
  if ('error' in saved) return redirect(fail(saved.error), 303);

  await purgeCacheTags([CACHE_TAG.catalog]);
  return redirect('/admin/categories', 303);
};
