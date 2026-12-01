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

py -m unittest discover tests      # Python: server, migrations, validation
node --test                        # Node 22+: records and streaks (tests/*.test.mjs)

git config core.hooksPath .githooks   # once per clone: turns on the personal-data check
```

The user's own copy usually runs headless (`pyw.exe`, from the Start-menu shortcut) on 8765. Static files are
re-read on every request, but a change to `lifestats.py` needs a restart: `--stop`, wait until port 8765 stops
answering, then start again. Starting too early fails with "Port 8765 is already in use". Do visual checks on
the demo, never on the real log.

## Current architecture

- **`lifestats.py`**: the whole server. Python 3.9+ standard library only: `http.server` (`ThreadingHTTPServer`)
  and `sqlite3`. It listens on 127.0.0.1 only and rejects other `Host` headers. JSON API under `/api/`, static
  files from `static/`. Nothing to install.
  - **Packaged** (frozen by PyInstaller as `lifestats-server.exe`, run by the desktop app): data defaults to
    `%APPDATA%\LifeStats`, no browser opens, and `static/` and `config.example.json` come from inside the exe.
    The app starts it with `--port 0 --port-file F --parent-pid P`. It writes the port it got to F, stops
    when process P ends, and answers `GET /api/health`. Run from source, everything is as before.
- **Database** `data/tracker.db`: `entries` (one row per day, values as a JSON object keyed by metric),
  `events` (timeline), `skipped_data` (values left blank on purpose). The format is versioned with
  `PRAGMA user_version` (`DATA_VERSION`); `migrate_db` brings old databases up to date.
- **Where things live** (all in `data/`, never committed):
  - `config.json`: the metrics; created from `config.example.json` on first run; re-read on every request
  - `settings.json`: style, mode, palettes, accent, layout
  - `backups/`: daily copies (last 30) and `pre-*.db` copies before one-time changes (never deleted)
  - `tracker.log`: output when started without a console
- **`demo.py`**: seeds the demo's made-up data.
- **`static/`**: `index.html`, `style.css` (every colour and font is a token; styles, modes, palettes and
  accents are token sets chosen by attributes on `<html>`), fonts, textures, icons.
- **`static/js/`**: plain ES modules, no build step, no dependencies.
  - Calculations with no DOM, testable in Node: `stats.js`, `records.js`, `correlate.js`, `util.js`
  - Shared state and the API client: `data.js`
  - Views: `main.js` (entry, tabs, URL hash), `log.js`, `statsview.js`, `corrview.js`, `recordsview.js`,
    `timeline.js`, `missing.js`, `settings.js`, `charts.js` (SVG)
- **Adding a setting value**: `SETTINGS` in `lifestats.py`, `static/js/settings.js`, and for a palette or
  accent its block in `style.css`. The tests check that they agree.
- **`tools/`**: one-off scripts the user runs on their own data, such as `upgrade_config_phase1.py` (dry run
  first, backup before writing).
- **Tests** in `tests/`: `test_server.py` (unittest, each test on a temp data folder and port 8799),
  `test_embeddable.py` (real server processes on temp folders and system-picked ports),
  `test_upgrade_config.py` (the tools, on temp copies) and `records.test.mjs` (`node:test`).

## Target architecture (not built yet)

The app is moving from a local web server to desktop and mobile apps with sync. Decisions are in `docs/adr/`:

- The UI talks only to a **Repository interface**, never to storage or the network directly (0002).
- Each device keeps a **local SQLite** database, synced by **PowerSync** (0002) with **Supabase** in the EU
  (Frankfurt) later (0001). Per-user isolation through row level security (0005).
- The UI moves to **React + TypeScript**, keeping the 3 styles, light/dark modes, palettes and accents (0003).
- **Tauri** for desktop, **Capacitor** for mobile (0004). Security: TLS, provider disk encryption, RLS,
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
