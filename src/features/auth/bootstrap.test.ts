import { describe, expect, it } from 'vitest';
import { adminSetupTokenRequired } from './bootstrap';

describe('adminSetupTokenRequired', () => {
  it('requires the deployment credential throughout gate-time bootstrap', () => {
    // Later password state is deliberately absent from this decision. A password written
    // by another request after middleware admission cannot disable the token check here.
    expect(adminSetupTokenRequired({ dev: false, bootstrap: true, behindAccess: false })).toBe(true);
  });

  it('does not ask an existing Admin session for the bootstrap credential', () => {
    expect(adminSetupTokenRequired({ dev: false, bootstrap: false, behindAccess: false })).toBe(false);
  });

  it('accepts verified Cloudflare Access instead', () => {
    expect(adminSetupTokenRequired({ dev: false, bootstrap: true, behindAccess: true })).toBe(false);
  });

  it('keeps local astro development open', () => {
    expect(adminSetupTokenRequired({ dev: true, bootstrap: true, behindAccess: false })).toBe(false);
  });
});
