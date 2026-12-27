import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { deleteCategory, getCategoryByPublicId } from '../../../../features/categories/db';
import { parseCategoryForm } from '../../../../features/categories/form';
import { saveCategory } from '../../../../features/categories/save';
import { parsePublicId } from '../../../../features/ids/publicId';
import { CACHE_TAG } from '../../../../features/cache/tags';
import { purgeCacheTags } from '../../../../features/cache/purge';

export const prerender = false;

// POST /api/admin/categories/:id — update, or delete when `_action=delete`.
// :id is the cat_ public ID; numeric row ids are not accepted.
export const POST: APIRoute = async ({ request, params, redirect }) => {
  const publicId = parsePublicId(params.id, 'category');
  const category = publicId ? await getCategoryByPublicId(env.DB, publicId) : null;
  if (!category) return new Response('Not found', { status: 404 });

  const form = await request.formData();

  if (String(form.get('_action')) === 'delete') {
    await deleteCategory(env.DB, category.id);
    await purgeCacheTags([CACHE_TAG.catalog]);
    return redirect('/admin/categories', 303);
  }

  const fail = (msg: string) =>
    redirect(`/admin/categories/${publicId}/edit?error=${encodeURIComponent(msg)}`, 303);

  const parsed = parseCategoryForm(form);
  if ('error' in parsed) return fail(parsed.error);

  const { name, slugInput, parentPublicId } = parsed.data;
  const saved = await saveCategory(env.DB, { name, slug: slugInput, parentPublicId }, category);
  if ('error' in saved) return fail(saved.error);

  await purgeCacheTags([CACHE_TAG.catalog]);
  return redirect('/admin/categories', 303);
};
