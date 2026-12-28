import { env } from 'cloudflare:workers';
import { vaultReady } from '../secrets/store';
import type { RuntimeCapabilities } from './availability';

/** Which optional parts of Cloudflare this deployment has. */
export function runtimeCapabilities(): RuntimeCapabilities {
  return {
    vault: vaultReady(),
    authSecret: !!env.AUTH_SECRET,
    images: !!env.IMAGES,
    emailBinding: !!env.EMAIL,
    ai: !!env.AI,
    vectorize: !!env.VECTORIZE,
  };
}
