# Keep the release repository free of PR objects

Date: 29 December 2026

## Status

Accepted for the v0.1 launch. Revisit when the maintainer's GitHub private-email setting is confirmed and a test PR proves that merge refs no longer expose a personal address.

## Context

The original repository exposed personal Gmail author metadata through old merge objects and hidden pull-request references. A fresh repository initially appeared to solve this, but GitHub then created an automatic test merge for its first review PR. That test merge also carried Gmail author metadata. Fast-forward merging the PR removed its advertised merge ref and made the PR's `merge_commit_sha` point to the clean head, but the test-merge object remained directly retrievable through GitHub's commit API.

Force-pushing branches cannot remove such cached or hidden objects. Repeated repository creation is not a substitute for checking every ref and object before publication.

## Decision

Perform code review in a separate private integration repository. Publish only the reviewed, sanitized commits to `invoicepulse/storekit-mcp-release`, using fast-forward pushes with the approved noreply identity. Do not create pull requests on the release repository before or during the launch, and never push local `refs/t3/*` checkpoints.

Immediately before making the repository public, scan every advertised ref and the full release history, and directly query every previously exposed SHA. After making it public, repeat those checks anonymously before publishing the release.

## Consequences

- Review evidence remains available in the private integration repository, while the public repository has no PR-created merge objects.
- The release can be tagged at the exact reviewed commit without GitHub adding a new merge author identity.
- Launch documentation and task closeout are prepared locally, reviewed in the integration repository, and fast-forwarded to the release repository.
- Normal PR-based maintenance can resume when the private-email setting has been verified; otherwise maintainer changes continue by reviewed fast-forward push.
