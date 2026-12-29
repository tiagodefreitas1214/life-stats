# 0014. Retire the Python server

- **Status:** Accepted
- **Date:** 2026-12-20
- **Supersedes:** [0008](0008-pyinstaller-server-exe.md)

## Context

Until Phase 4, Life Stats was a Python server (`lifestats.py`, standard library only) with a page in front of it.
The Windows app started it as a sidecar, `lifestats-server.exe`, which PyInstaller built (0008). Phase 4 moves the
data onto a SQLite database that the page reaches through the Repository interface (0002), on one driver interface
(0012), in the data model of schema version 1 (0013). In a browser that database is SQLite WASM; on the desktop it
is a native file behind two commands. Neither needs a server.

By step 4.4c nothing uses the server any more:
- the page reads and writes its own database (4.3);
- the desktop app no longer starts it (4.4b);
- every feature of the server is marked ported, rebuilt in a named step, or dropped on purpose
  (`docs/archive/server-checklist.md`);
- the rules its tests held that outlive it run in Vitest (4.4a).

Keeping Python would mean two implementations of every rule, and a language and a toolchain that nothing ships.

## Decision

We will delete the Python server and everything that exists only for it:
- `lifestats.py`, `demo.py`, `config.example.json` and `tests/`;
- the server exe's build: `tools/build_server.py`, `tools/lifestats-server.spec`, `tools/requirements-build.txt`
  (PyInstaller) and `tools/smoke-server-exe.ps1`;
- the `python` ×3 and `windows` CI jobs, and the `protect-main` ruleset's Python checks. The required checks
  become `node`, `e2e`, `personal-data` and `desktop (windows)`;
- ADR 0011's converter from the old formats (`web/src/model-0011/`), since the rebuild has no importer for the old
  log.

Python is no longer a tool of the project. A one-off script, for example one that reads the user's own data, is
written in TypeScript and run with Node, which the page already needs.

The last commit with all of it is tagged `v0-python`, so any of it can be read or brought back from there.

## Consequences

- One language for the page and its rules (TypeScript), plus Rust for the app's few native commands. CI is
  shorter.
- PyInstaller and its hashed requirements no longer need updating, and no unsigned PyInstaller exe can raise a
  virus warning.
- The installed 0.2.0 app keeps working as it is: its server exe is inside its own installer. Nothing built from
  this repository replaces it before 0.7.0.
- 0.2.0's history is not converted. Whether to import it is decided with ADR 0012's 0.7.0 list, and ADR 0011's
  `convert.ts` stays recoverable from the `v0-python` tag.
- The server's daily backups are gone until `db_backup` (the 0.7.0 list, 0012). Until then the app holds only the
  demo, and step 4.6's export is the user's copy.
- Running Life Stats "from source" no longer means a Python command: in a browser it is `npm run dev` in `web/`, on
  a database inside the browser (the demo), and on Windows the desktop app.
