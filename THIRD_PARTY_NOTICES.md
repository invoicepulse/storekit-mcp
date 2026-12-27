# Third-party notices

Code in this repo that came from other projects. npm packages are not listed here; they carry their own licences.

## minshop

- Source: https://github.com/ddyy/minshop
- Commit: `c964bf746926ae039a97d69720eee26fb97ba06f` (`main`, 11 August 2026)
- Licence: MIT, Copyright (c) 2026 Daniel Yang. The full notice is in [LICENSE](LICENSE).
- Used for: the starting code of the whole store, admin and MCP server.
- Left out: `create-minshop/` and the workflow that publishes it to npm. Its `AGENTS.md` is now `docs/codebase.md`.
- Also taken: the fix in [pull request 25](https://github.com/ddyy/minshop/pull/25) by halcycon (`f0078090`), not yet merged there, which stops a failed cache purge from breaking Admin saves.
