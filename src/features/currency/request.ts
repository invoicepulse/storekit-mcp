import { env } from 'cloudflare:workers';
import { getStoreCurrency } from './store';

/**
 * The store currency for this request. Middleware has already loaded the settings for
 * pages; API routes, partials and a page whose settings read failed go to D1.
 */
export async function requestCurrency(locals: App.Locals): Promise<string> {
  return locals.settings?.currency ?? getStoreCurrency(env.DB);
}
