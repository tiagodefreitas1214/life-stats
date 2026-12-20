# Life Stats

A private, local log of daily numbers (sleep, habits, mood, anything the user defines) with stats, records,
streaks and a timeline of life events, on the user's own computer. Elsewhere, each in one place: what it does for
the user (features, config format, how the numbers work, the API) in `README.md`; the tools on this PC and every
test suite in `docs/dev-setup.md`; the decisions in `docs/adr/README.md`; plans in progress in `docs/plans/`.

## Hard rules

- **Never open, read, modify, copy or commit the user's own data:** `data/` (if it is still in the folder) and
  `%APPDATA%\LifeStats` (and any `%APPDATA%\LifeStats-before-import-*` folder). Nothing in the rebuild needs it:
  work on the demo or on temporary folders, as the tests do. If a task seems to need real data, ask instead.
- **Personal data never enters the repo**, which is public. `.gitignore` and the pre-commit hook
  (`.githooks/pre-commit`) block `data/`, databases, backups, logs, exports and `.env`. Never weaken either, and
  never use `--no-verify`.
- **Propose a short plan and wait for the user's OK before writing code.**
- **Every PR has tests, and they pass.** A bug fix gets a test that fails without the fix. `main` always builds and
  passes its tests, even while features are disconnected.
- **One ADR per big decision** (a new dependency, storage, sync, framework, security or licence choice), in
  `docs/adr/` from `0000-template.md`. To change an Accepted ADR, write a new one that supersedes it.

## Rebuild mode (from 18 Dec 2026 until the first usable version)

The user has stopped relying on this app until the first usable version (end of Phase 7 in the engineering plan).
Until then the goal is the best final product, not keeping today's app working.

- **Break what the plan replaces.** You may rewrite or delete any part of the app, its tests and its docs when a
  plan step calls for it. The page, the server and the desktop app don't have to keep working between steps; a
  step may leave a feature disconnected until a later step connects it. Say so in the PR.
- **No backward compatibility.** No migrations of old data formats, no importer for the old log unless a plan step
  asks for one, no old and new code side by side "just in case". Delete what the new design replaces.
- **No pixel comparison.** `visual:base` / `visual:compare` and the "nothing visible changes" rule are retired.
  Look at the page (on the demo) only when a step changes how it looks; CI's screenshots are enough.
- **No releases.** No installers, tags, GitHub Releases or install tests until the first usable version. The
  version numbers in the plan are milestones.
- **Choose the design that will still be right in a month** over a temporary bridge. If a step needs a
  temporary bridge, it needs the user's OK first.
- **Speed:** run locally only the suites the change touches (CI runs everything); merge with
  `gh pr merge --auto --squash --delete-branch` and start the next step from `main` once it merged.
- What does not change: protected `main`, one step = one issue = one PR, green CI, tests, ADRs, English, and the
  hard rules above.

## Commands (Windows, from the repo root)

```powershell
py lifestats.py                    # run: http://localhost:8765, opens the browser
py lifestats.py --app              # run in its own Edge window
py lifestats.py --no-browser       # run the server only
py lifestats.py --demo             # made-up data in a temp folder, port 8766; deleted on stop
py lifestats.py --stop             # stop the running server (POST /api/shutdown)

py -m unittest discover tests      # Python: server, migrations, validation, import, desktop config

cd web; npm ci                     # once per clone and after package-lock.json changes: the page's pinned tools
npm run build                      # web/dist/, the page the server serves (needed before running from source)
npm run dev                        # the page with live reload on :5173, on its own database in the browser (the demo)
npm run check                      # types, lint, formatting, unit tests (Vitest) and build, as in CI
npm run e2e                        # build, then end-to-end tests (Playwright) on `vite preview` (port 8790), each on
                                   # a new database filled with the demo; Edge on Windows, Chromium elsewhere;
                                   # screenshots in test-results/screenshots/
npm run perf                       # speed on 5 years of made-up days (port 8791): a table and test-results/perf.json

py -3.13 tools\build_server.py --copy-to desktop\src-tauri\binaries   # builds web/, then lifestats-server.exe
cd desktop; npm ci                 # once: the pinned Tauri CLI
npm run dev                        # the app from source; a debug build opens the demo unless --data is given
npm run build                      # the installer: src-tauri\target\release\bundle\nsis\Life Stats_<v>_x64-setup.exe
cd src-tauri; cargo test           # Rust: port file, waits, HTTP client, import texts

powershell -ExecutionPolicy Bypass -File tools\smoke-server-exe.ps1   # the server exe runs without Python
powershell -ExecutionPolicy Bypass -File tools\smoke-desktop.ps1      # builds the app, checks it end to end
powershell -ExecutionPolicy Bypass -File tools\test-installer.ps1     # installs, uninstalls, reinstalls (temp data)

git config core.hooksPath .githooks   # once per clone: turns on the personal-data check
```

The user's log lives in the **installed Windows app** (Start menu "Life Stats", data in `%APPDATA%\LifeStats`,
protected like `data/`). `data/` holds the log from before 0.1.0, kept untouched as an extra backup: never run
`py lifestats.py` without `--demo` or `--data`, which would open it. A change to `lifestats.py` or `web/` reaches
the app only through a new server exe and installer. The smoke test and `test-installer.ps1` refuse to run while
Life Stats is running (a second launch only focuses the open window) and `test-installer.ps1` refuses to replace
an existing install unless `-AllowReinstall`: ask the user first. Do visual checks on the demo (`py lifestats.py
--demo` or `npm run dev`), never on the real log.

## Where things are

- **`lifestats.py`**: the whole server, Python 3.9+ standard library only (`http.server`, `sqlite3`), on 127.0.0.1
  only. The JSON API under `/api/`, and the page from `web/dist/`. `migrate_db` brings an old database up to date
  (`DATA_VERSION` in `PRAGMA user_version`); `POST /api/import` (`import_folder`) brings another data folder in.
  - Packaged as `lifestats-server.exe` (PyInstaller, ADR 0008) for the app: data in `%APPDATA%\LifeStats`, the page
    inside the exe. Started with `--port 0 --port-file F --parent-pid P`: it writes its port to F, answers
    `GET /api/health`, and stops when process P ends.
- **A data folder** (what is in it: README, "Your data stays yours"): `tracker.db` holds `entries` (a day's values
  as JSON keyed by metric), `events` and `skipped_data`; `config.json` is re-read on every request. `demo.py` makes
  the demo's.
- **`desktop/`**: the Windows app, Tauri 2 (ADR 0004, 0009). It shows the server's page and nothing else (no IPC).
  `src/`: its loading and error pages. `src-tauri/src/`: `sidecar.rs` (starts the server exe from `binaries/`,
  waits for its port file and health, stops it on exit), `import.rs` (File → Import from a folder…), `http.rs` (a
  client for 127.0.0.1), `main.rs` (window, navigation limits, single instance, menu).
  - The installer: NSIS, per user, into `%LOCALAPPDATA%\Life Stats`. Uninstalling never deletes `%APPDATA%\LifeStats`;
    the identifier (`com.tiagodefreitas.lifestats`, provisional) must never be `LifeStats`.
  - The version: `tauri.conf.json`, `Cargo.toml` + `Cargo.lock`, `desktop/package.json` and `web/package.json` with
    their lockfiles, and `CHANGELOG.md` (`web/src/project.test.ts` keeps them equal, with the app's other config
    rules). `.github/workflows/release.yml` is paused until 0.7.0: it runs only when started by hand.
- **`web/`**: the page, a Vite project (ADR 0010) built into `web/dist/`; its tools pinned in `package.json` and the
  lockfile, each listed in ADR 0010. TypeScript is strict; Prettier formats every file. In `src/`:
  - `style.css`: every colour and font is a token; styles, modes, palettes, accents and fonts are token sets picked by
    attributes on `<html>`; every font size is `calc(Npx * var(--text-scale))`, `textPx()` in TypeScript.
  - The frame: `main.tsx` (the only module that does anything when imported: it opens the database, puts the saved
    settings on the page with `settings/look.ts`, and draws `App`), `App.tsx` (header, tabs, the address,
    loading, Ctrl+S, leaving with unsaved work, the chart tooltip), `shell/`, and `nav.ts` (tab switching for views).
  - The data: `repository/` is the only way to it (ADR 0002), and nothing calls `fetch`: the `Repository` interface,
    `LocalRepository` (`local.ts`: the data model's rows on a `db/` driver, each save one transaction;
    `local-config.ts` reads them as the page's config; `start.ts` fills an empty database with the demo, marked
    'demo', until step 5.13), `MemoryRepository` (the fake for tests), `rules.ts` (what both accept, with the
    messages) and `contract.test.ts` (what both pass). In a browser the database is SQLite WASM on OPFS in a worker
    (`db/browser.ts`, `db/worker.ts`), which holds a lock so a second tab is refused.
    `data.ts` is the store, read by views through `useStore.ts`; `types.ts` the shapes of the config and the log.
    `demo/`: the demo's made-up days as the data model's rows, seeded (150 days, or five years for the records snapshot
    and, from step 4.3, the speed tests).
  - Calculations with no DOM: `stats.ts`, `util.ts` (dates and numbers).
  - One folder per view, its rules (no DOM) next to its components: `log/`, `stats/`, `correlations/` (inside Stats:
    the numbers in `maths.ts`, their words in `words.ts`, which pairs in `pairs.ts`), `records/` (the numbers in
    `calc.ts`, their words in `rows.ts`), `timeline/`, `missing/`, `settings/`. Shared: `charts/` (our own SVG, no chart
    library) and `components/`. `model/`: the data model, schema version 1 (ADR 0013), used by the page from step 4.3;
    `db/`: the SQL driver interface every storage sits behind (ADR 0012); `model-0011/`: ADR 0011's model and
    converter, kept until step 4.4c.
  - Words: `i18n.ts` (`t()`, `locale()`, `useLanguage()`) and `locales/en.json`, `es.json`. Every word the page shows,
    `aria-label`, `title` and `placeholder` included, goes through `t()`, plurals with `count`. Names the user wrote
    are never translated and carry `data-user-text`; a default event tag and the "Other" category are translated by
    key. Server errors and the desktop menu are in English only.
- **Adding a setting value**: `SETTINGS` in `lifestats.py`, `web/src/settings/options.ts`, its words in both
  `locales/*.json` (`settings.<key>.<value>`), and for a palette or accent its block in `style.css`.
- **`tools/`**: the server exe build (`build_server.py`, `lifestats-server.spec`, `requirements-build.txt`),
  `draw-icon.ps1` (the `.ico` from `web/public/icon.svg`), and the smoke and install tests. A one-off script for the
  user's own data goes here too: dry run first, backup before writing.
- **Tests**: Python in `tests/` (their shared set-up in `tests/helpers.py`); the page's next to their modules
  (`*.test.ts`, Vitest; `*.test.tsx` components start with `// @vitest-environment jsdom`), their shared set-up in
  `web/src/testing/` (the one test config, `seedStore()`, `localRepository()`, `fakeToday()`, and what is undone
  after each test); end to end in `web/e2e/` (Playwright on the demo, by role and visible text; `useSettings()`
  and `choose()` in `fixtures.ts`); Rust in `desktop/src-tauri/src/`. Most rules above have a test that checks them.
  Each suite's command and what it covers: `docs/dev-setup.md`.

## Where it's going

Phase 4 replaces the Python server with a local SQLite database on each device, on a data model built once for
every later phase (ADR 0013, which extends 0011). From Phase 10, PowerSync syncs it with Supabase in the EU
(ADR 0001, 0002, 0005); Capacitor brings mobile (ADR 0004). Each decision and its status: `docs/adr/README.md`.
Until a plan step builds a piece, what is above is what exists.

## Working a whole phase

The user may hand over a whole phase of the engineering plan in one prompt. Do everything you can yourself
(commands, code, tests, issues, PRs, merges); leave to the user only what truly needs them.

1. **Plan round, nothing written yet.** Read this file, `docs/adr/`, `docs/dev-setup.md` and the phase's issues
   (`gh issue list --milestone "<phase>" --state all`); skip steps whose issue is closed. Give one plan for the
   whole phase: the steps in order, each with the files it changes, its tests and what you will run; then what only
   the user can do (an admin prompt, a window, a command on their own data, a decision). Ask every question at
   once, then wait for the OK.
2. **Run** every step without pausing between them: the issue (create it if missing: label `plan-step`, milestone =
   the phase), a branch, code and tests, the suites locally, Conventional Commits, push, a PR with `Closes #N`,
   `gh pr merge --auto --squash --delete-branch` (it merges only when every check is green); once merged,
   `git switch main` and `git pull`. Fix a red check on the same branch; after two failed fixes, stop and report.
3. **Stop and ask first** before anything that would read or change the user's data (see the hard rules), installing
   software (say what and why, so the user can accept the admin prompt), changing repository or account settings,
   deleting anything outside the repo, and any dependency or decision not in the approved plan (it needs an ADR).
4. **Report** one line after each merged PR (step, PR, what changed); at the end, what the user must check by hand
   and anything left open.
5. **Long sessions:** if the context is filling up, finish the current PR and say so. A new session with the same
   prompt resumes from the issues still open.

## Conventions

- **English** for code, comments, commits, issues, PRs and docs.
- **Conventional Commits**: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:` (optionally `test:`).
  Example: `feat: add the Repository interface`.
- **Branches**: `<type>/<phase>-<step>-<short-name>`, for example `feat/2-3-tauri-window`.
- **One plan step = one issue = one branch = one PR.**
  - Issue: label `plan-step`, milestone = the phase.
  - PR: tests green, body says `Closes #N`, **squash merge**.
- Code style follows what is there: small functions with a docstring or comment saying *why*; plain-language
  error messages a user can act on; no new dependencies without an ADR.
