/**
 * Whether the setup POST needs the deployment credential. `bootstrap` is the
 * middleware's gate-time decision, not a fresh password read: if another request
 * completes setup while this one is running, this request still cannot skip the
 * token check. Existing Admin sessions and verified Access never take this path.
 */
export function adminSetupTokenRequired({
  dev,
  bootstrap,
  behindAccess,
}: {
  dev: boolean;
  bootstrap: boolean;
  behindAccess: boolean;
}): boolean {
  return !dev && bootstrap && !behindAccess;
}
