import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getMediaByPublicId } from '../../../../features/media/db';
import { deleteMedia } from '../../../../features/media/delete';
import { getStorage } from '../../../../features/storage';
import { parsePublicId } from '../../../../features/ids/publicId';

export const prerender = false;

// POST /api/admin/media/:id — `_action=delete` removes a library item.
// :id is the med_ public ID; numeric row ids are not accepted.
export const POST: APIRoute = async ({ request, params, redirect }) => {
  const publicId = parsePublicId(params.id, 'media');
  if (!publicId) return new Response('Invalid id', { status: 400 });

  const form = await request.formData();
  if (String(form.get('_action')) !== 'delete') {
    return new Response('Unknown action', { status: 400 });
  }

  const wantsJson = request.headers.get('accept')?.includes('application/json');
  const media = await getMediaByPublicId(env.DB, publicId);
  if (!media) return new Response('Not found', { status: 404 });

  const result = await deleteMedia(env.DB, getStorage(), media);
  if ('error' in result) {
    return wantsJson
      ? new Response(JSON.stringify({ error: result.error }), {
          status: 409,
          headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
        })
      : redirect(`/admin/media?error=${encodeURIComponent(result.error)}`, 303);
  }

  return wantsJson
    ? new Response(JSON.stringify({ deleted: publicId }), {
        headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
      })
    : redirect('/admin/media', 303);
};
