# Life Stats

A private, local log of daily numbers (sleep, habits, mood, anything the user defines) with stats, records,
streaks and a timeline of life events. It runs on the user's own computer; their real log lives in `data/`.
User-facing detail (features, config format, how the numbers work, the API table) is in `README.md`.
The tool versions on this PC are in `docs/dev-setup.md`.

## Hard rules

- **Never open, read, modify, copy or commit anything in `data/`.** It is the user's personal log. That includes
  `data/config.json`, `data/settings.json`, `data/tracker.db`, `data/backups/` and `data/tracker.log`.
  The same goes for **`%APPDATA%\LifeStats`** (and any `%APPDATA%\LifeStats-before-import-*` folder): the
  installed Windows app keeps the user's log there. If a task seems to need real data, ask instead.
- Work on throwaway data only: the demo (`--demo`) or a temp folder (`--data DIR --port N`), as the tests do.
- **Back up before anything touches real data.** Any change that rewrites stored data (a migration, a key rename,
  a conversion) takes a backup first that is never pruned, then runs in one transaction. Follow `migrate_db`,
  `rename_keys` and `convert_levels` in `lifestats.py`.
- **Propose a short plan and wait for the user's OK before writing code.**
- **Every PR has tests, and they pass.** A bug fix gets a test that fails without the fix.
- **One ADR per big decision** (a new dependency, storage, sync, framework, security or licence choice), in
  `docs/adr/` from `0000-template.md`. Don't silently go against an Accepted ADR: propose a new one that
  supersedes it.
- Personal data never enters the repo. `.gitignore` and the pre-commit hook (`.githooks/pre-commit`) block
  `data/`, databases, backups, logs, exports and `.env`. Never weaken either, and never use `--no-verify`.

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
npm run dev                        # the page with live reload on :5173, /api/ sent to the demo on :8766
npm run check                      # types, lint, formatting, unit tests (Vitest) and build, as in CI
npm run e2e                        # build, then end-to-end tests (Playwright) on a demo server on port 8790;
                                   # Edge on Windows, Chromium elsewhere; screenshots in test-results/screenshots/
npm run visual:base                # on main, before branching: pictures of the 42 views into e2e-baseline/ (gitignored)
npm run visual:compare             # on the branch, the same day: every view must match them pixel for pixel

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

## Current architecture

- **`lifestats.py`**: the whole server. Python 3.9+ standard library only: `http.server` (`ThreadingHTTPServer`)
  and `sqlite3`. It listens on 127.0.0.1 only and rejects other `Host` headers. JSON API under `/api/`, the page
  from `web/dist/` (built by Vite; without a build, `/` answers with a "build it first" page). Nothing to install
  for the server itself.
  - **Packaged** (frozen by PyInstaller as `lifestats-server.exe`, run by the desktop app): data defaults to
    `%APPDATA%\LifeStats`, no browser opens, and the page (`web/dist/`, packed as `static/`) and
    `config.example.json` come from inside the exe.
    The app starts it with `--port 0 --port-file F --parent-pid P`. It writes the port it got to F, stops
    when process P ends, and answers `GET /api/health`. Run from source, everything is as before.
  - `POST /api/import` (`import_folder`) brings another data folder in: it checks it, backs up the folder in use
    to `<folder>-before-import-<time>`, copies with SQLite's backup API from a read-only connection, migrates,
    and compares the counts. The source is never changed.
- **`desktop/`**: the Windows app, Tauri 2 (ADR 0004, 0009), with a plain front end (`src/`: loading and error
  pages). It shows the server's page and nothing else; the page gets no IPC.
  - `src-tauri/src/sidecar.rs`: starts `lifestats-server.exe` (from `binaries/`, built by `build_server.py`) with
    `--port 0 --port-file %TEMP%\life-stats\server-<app pid>.json --parent-pid <app pid> --no-browser`, waits for
    the port file and `/api/health` (20 s), then loads `http://localhost:<port>/`; on exit `POST /api/shutdown`,
    5 s, then `taskkill /T`. App arguments `--data DIR` and `--demo` go to the server.
  - `import.rs` (File → Import from a folder…), `http.rs` (a client for 127.0.0.1), `main.rs` (window, navigation
    limits, single instance, menu).
  - Installer: NSIS, per user, into `%LOCALAPPDATA%\Life Stats`. Uninstalling never deletes `%APPDATA%\LifeStats`;
    the identifier (`com.tiagodefreitas.lifestats`, provisional) must never be `LifeStats`.
  - Version in `tauri.conf.json`, `Cargo.toml` + `Cargo.lock`, `desktop/package.json` and `web/package.json` (each
    with its lockfile; `test_release.py` keeps them equal) and `CHANGELOG.md`.
    `.github/workflows/release.yml` builds, tests and publishes the installer on a `v*` tag.
- **Database** `data/tracker.db`: `entries` (one row per day, values as a JSON object keyed by metric),
  `events` (timeline), `skipped_data` (values left blank on purpose). The format is versioned with
  `PRAGMA user_version` (`DATA_VERSION`); `migrate_db` brings old databases up to date.
- **Where things live** (`%APPDATA%\LifeStats` for the app, `data/` run from source; never committed):
  - `config.json`: the metrics; created from `config.example.json` on first run; re-read on every request
  - `settings.json`: style, mode, palettes, accent, layout, week start, font, text size, language
  - `backups/`: daily copies (last 30) and `pre-*.db` copies before one-time changes (never deleted)
  - `tracker.log`: output when started without a console
- **`demo.py`**: seeds the demo's made-up data.
- **`web/`**: the page, a Vite project (ADR 0010), built into `web/dist/` (never committed). `index.html`;
  `public/` (fonts, textures, icons, copied as they are); `src/style.css` (every colour and font is a token;
  styles, modes, palettes, accents and fonts are token sets chosen by attributes on `<html>`; every font size is
  `calc(Npx * var(--text-scale))`, `textPx()` in TypeScript, which `style.test.ts` checks). Tools pinned in
  `package.json` with the lockfile; each one is listed in ADR 0010, and a test checks it. TypeScript is strict;
  Prettier formats every file, `style.css` and `index.html` included.
- **`web/src/`**: the modules, all TypeScript; views are React components (`.tsx`).
  - Calculations with no DOM, in TypeScript with their unit tests: `stats.ts`, `records.ts`, `correlate.ts`,
    `util.ts` (dates and numbers in the page's language); the shapes of the config and the log in `types.ts`
  - **Words**: `i18n.ts` (i18next, ADR 0010: `t()`, `setLanguage()`, `locale()` for `Intl`, `useLanguage()` so a
    view redraws when the language changes) and `locales/en.json`, `es.json`. Every word the page shows, `aria-label`,
    `title` and `placeholder` included, goes through `t()`; plurals use `count` with `_one`/`_other` keys. Names the
    user wrote are never translated and carry `data-user-text`; a default event tag and the "Other" category are
    translated by key. `locales.test.ts` checks both files have the same keys and placeholders and that every key
    is used; `e2e/spanish.spec.ts` walks every tab in Spanish looking for English left over. Server errors and the
    desktop menu stay English until Phase 4
  - **`repository/`**: the only way to the data (ADR 0002). `types.ts` (the `Repository` interface), `http.ts`
    (`HttpRepository` over the server's API: the only module that may call `fetch`, which ESLint enforces),
    `memory.ts` (`MemoryRepository`, the fake), and `contract.test.ts`, the tests every repository passes (the
    HTTP one against a real server on a temp folder, started by `web/test/api-server.mjs` through `test/server.mjs`)
  - **`model/`**: the new data model (ADR 0011), not used by the app yet. `schema.sql` (the tables for SQLite and,
    by the type map in the ADR, Postgres), `types.ts` (a row type per table, column for column), `convert.ts`
    (`fromLegacy` and `toLegacy` between today's export, config and settings and the model, local times to UTC
    with `Intl`), `convert.test.ts` (hand-made edge cases) and `roundtrip.test.ts` (the demo's whole log there and
    back, read by `web/test/demo-export.mjs` from `lifestats.py --demo`)
  - The store: `data.ts` (config, days, events, skips, the week start, and their lookups; changes go through setters,
    which notify `subscribe()` listeners, for `useSyncExternalStore` from 3.5) and the repository the views save
    through
  - The React shell: `main.tsx` (entry: the repository, then React draws into `<main id="root">`; the only module
    that does anything when imported, which `imports.test.ts` checks), `App.tsx` (header, offline banner, loading,
    tab switching, the address, Ctrl+S and leaving with unsaved work, the one chart tooltip), `shell/` (`Tabs.tsx`,
    the WAI-ARIA tab list; `hash.ts`, the address; `Panel.tsx`, the section every view is drawn in;
    `BrandLogo.tsx`), `nav.ts` (how views switch tabs and update the address without importing the shell)
  - Views drawn by React (a view that shows the log reads the store through `useStore.ts`): `settings/`
    (`options.ts`, the list of settings and their values; `SettingsView.tsx`), `missing/` (`days.ts`, the blank and
    skipped days, also behind the Log tab's reminder; `MissingView.tsx`), `timeline/` (`events.ts`, the rules with no
    DOM; `TimelineView.tsx`, `EventCard.tsx`, `MonthNumbers.tsx`, `tags.tsx`), `records/` (`view.ts`, what the tab
    shows, from `records.ts`; `RecordsView.tsx`), `log/` (`session.ts`, the open day, its unsaved draft and its
    saving, with no DOM, which the shell flushes before switching tabs or leaving; `model.ts`, the rules;
    `LogView.tsx`, `controls.tsx`, `Reminder.tsx`), `stats/` (`place.ts`, the range, grouping and charted metrics,
    a small store the address reads; `range.ts`, `series.ts`, `cards.ts`, `weekdays.ts`, `tables.ts`, what each part
    shows, with no DOM; `StatsView.tsx`, which draws only while its tab is open, `OverTime.tsx`, `StatCards.tsx`,
    `panels.tsx`), `corr/` (How your metrics move together: `model.ts`, the pairs, the findings and one pair's words,
    with no DOM; `selection.ts`, the picked pair and Same day / Next day, kept in the address;
    `CorrelationsPanel.tsx`); small shared pieces in `components/` (`ProgressBar.tsx`, the goal bar, with `meter.ts`)
  - Charts, SVG drawn by our own code (no chart library) in `charts/`: `timeSeriesPlan.ts` (the over-time chart's
    scale, marks and labels, with no DOM), `TimeSeries.tsx`, `Sparkline.tsx` (and the dot strip), `Scatter.tsx`
    (a pair's scatter and its yes/no strip), `tip.tsx` (one tooltip for every chart, mounted once by App)
- **Adding a setting value**: `SETTINGS` in `lifestats.py`, `web/src/settings/options.ts`, its words in both
  `locales/*.json` (`settings.<key>.<value>`), and for a palette or accent its block in `style.css`. The tests check
  that they agree.
- **`tools/`**: one-off scripts the user runs on their own data, such as `upgrade_config_phase1.py` (dry run
  first, backup before writing); the server build (`build_server.py`, `lifestats-server.spec`, pinned
  `requirements-build.txt`, ADR 0008); `draw-icon.ps1` (the `.ico` from the numbers of `web/public/icon.svg`); and the
  smoke and install tests (`smoke-server-exe.ps1`, `smoke-desktop.ps1`, `test-installer.ps1`).
- **Tests** in `tests/`: `test_server.py` (unittest, each test on a temp data folder and port 8799; the static-file
  tests use a small stand-in page, so the Python tests never need Node or a build),
  `test_embeddable.py` (real server processes on temp folders and system-picked ports), `test_import.py`
  (imports between temp folders), `test_upgrade_config.py` (the tools, on temp copies), `test_build_tools.py`,
  `test_desktop.py` and `test_installer_guard.py` (the build and app config, the install test's guards),
  `test_release.py` (version and changelog), `test_model_schema.py` (the new model's `schema.sql` in Python's
  sqlite3); the page's unit tests next to their modules in `web/src/*.test.ts`
  (Vitest: records and streaks, dates and numbers, the repository contract, the store; they need Python for the
  HTTP repository's test server), with component tests in `*.test.tsx` (React Testing Library, in jsdom: a
  `// @vitest-environment jsdom` first line); end-to-end tests in `web/e2e/` (Playwright, on the demo; they
  find things by role and visible text so they survive the move to React, and fail on any error in the page);
  Rust tests in `desktop/src-tauri/src` (`cargo test`).

## Target architecture (not built yet)

The app is moving from a local web server to desktop and mobile apps with sync. Decisions are in `docs/adr/`:

- The UI talks only to a **Repository interface**, never to storage or the network directly (0002).
- Each device keeps a **local SQLite** database, synced by **PowerSync** (0002) with **Supabase** in the EU
  (Frankfurt) later (0001). Per-user isolation through row level security (0005). Its tables are the data model of
  0011 (`web/src/model/`): one row per value, UUIDs, UTC times, soft deletes.
- The UI moves to **React + TypeScript**, keeping the 3 styles, light/dark modes, palettes and accents (0003).
- **Tauri** for desktop (built in Phase 2, around the Python server until Phase 4), **Capacitor** for mobile (0004). Security: TLS, provider disk encryption, RLS,
  optional 2FA; no end-to-end encryption (0005). English in the repo (0006); public, all rights
  reserved, no licence granted (0007).

Until a step of the plan builds a piece of this, the current architecture above is what exists.

## Working a whole phase

The user may hand over a whole phase of the engineering plan in one prompt. Do everything you can yourself
(commands, code, tests, issues, PRs, merges); leave to the user only what truly needs them.

1. **Plan round, nothing written yet.** Read this file, `docs/adr/`, `docs/dev-setup.md` and the phase's issues
   (`gh issue list --milestone "<phase>" --state all`); skip steps whose issue is closed. Give one plan for the
   whole phase: the steps in order, and for each the files it changes, its tests and what you will run. Then
   the short list of what only the user can do (accept a Windows admin prompt, click through a window, run a
   one-off command on their own data, decide something). Ask every question at once, then wait for the OK.
2. **Run.** After the OK, work through every step without pausing between them. For each step: the issue
   (create it if missing: label `plan-step`, milestone = the phase), a branch, code and tests, both test suites
   locally, Conventional Commits, push, a PR with `Closes #N`, `gh pr checks --watch`, then
   `gh pr merge --squash --delete-branch` only when every check is green, then `git switch main` and
   `git pull`. Fix a red check on the same branch; after two failed fixes, stop and report.
3. **Stop and ask first** before anything that would read or change `data/` (write a script or an app feature
   instead, tested on throwaway data, and let the user run it on their own data), installing software (say
   what and why, so the user can accept the admin prompt), changing repository or account settings, deleting
   anything outside the repo, and any dependency or decision that is not in the approved plan (it needs an ADR).
4. **Report.** After each merged PR, one line: step, PR, what changed. At the end: what the user must check by
   hand, and anything left open.
5. **Long sessions.** If the context is filling up, finish the current PR and say so. The user starts a new
   session with the same prompt, and you resume from the issues that are still open.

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
