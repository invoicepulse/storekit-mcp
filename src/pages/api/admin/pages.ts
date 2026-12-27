import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { startPage } from '../../../features/pages/save';

export const prerender = false;

// POST /api/admin/pages — create an unpublished draft, then send the author to
// the editor. Two steps on purpose: attaching media needs a page id, so the
// editor only opens once the row exists.
export const POST: APIRoute = async ({ request, redirect }) => {
  const form = await request.formData();
  const title = String(form.get('title') ?? '').trim();
  if (!title) {
    return redirect(`/admin/pages/new?error=${encodeURIComponent('Title is required.')}`, 303);
  }

  const created = await startPage(env.DB, title, String(form.get('slug') ?? '').trim());
  // The editor URL uses the page_ public ID.
  return redirect(`/admin/pages/${created.public_id}/edit`, 303);
};
