import type { D1Database } from '@cloudflare/workers-types';
import type { StorageProvider } from '../storage';
import { deleteMediaRecord, type Media } from './db';
import { describeUsage, mediaUsage } from './usage';

/**
 * Delete a library image for good. This is the ONLY place an object leaves
 * storage; Admin and the MCP tools both come through here.
 */
export async function deleteMedia(
  db: D1Database,
  storage: StorageProvider,
  media: Media,
): Promise<{ deleted: true } | { error: string }> {
  // One guarded statement: it deletes only while nothing references the row, so
  // there is no window between checking and deleting. A null result means it
  // refused — resolve usage afterwards purely to explain why.
  const deletedKey = await deleteMediaRecord(db, media.id);
  if (!deletedKey) {
    return { error: `Still used by ${describeUsage(await mediaUsage(db, media.id))}. Remove it there first.` };
  }

  // Row first, object second. A failed object delete leaves an invisible orphan;
  // the reverse order would leave a live row pointing at a missing file, which
  // shows as a broken image everywhere it was used.
  try {
    await storage.delete(deletedKey);
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'media_object_delete_failed',
        mediaId: media.id,
        key: deletedKey,
        message: err instanceof Error ? err.message : String(err),
      }),
    );
  }
  return { deleted: true };
}
