# Life Stats

A private, local log of daily numbers (sleep, habits, mood, anything the user defines) with stats, records,
streaks and a timeline of life events, on the user's own computer. The Redesign is built and the user has checked it; the
year goals are built, and wait for that check (`docs/plans/year-goals.md`).

This file is the map. The rules of each folder are in its own `CLAUDE.md`, which loads when you work there.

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

`.claude/settings.json` also denies Claude Code the user's data. It is an extra lock, and the rule above is what counts: it
doesn't stop a program that opens a file itself, nor a shell search of the whole folder (`grep -r … .`). Search with the
Grep tool, or in named folders.

## Rebuild mode (from 18 Dec 2026 until the first usable version)

The user has stopped relying on this app until the first usable version (end of Phase 7 in the engineering plan).
Until then the goal is the best final product, not keeping today's app working.

- **Break what the plan replaces.** You may rewrite or delete any part of the app, its tests and its docs when a
  plan step calls for it. The page, the server and the desktop app don't have to keep working between steps; a
  step may leave a feature disconnected until a later step connects it. Say so in the PR.
- **No backward compatibility.** No migrations of old data formats, no importer for the old log unless a plan step
  asks for one, no old and new code side by side "just in case". Delete what the new design replaces.
- **No pixel comparison.** Look at the page (on the demo) only when a step changes how it looks; CI's screenshots
  are enough.
- **No releases.** No installers, tags, GitHub Releases or install tests until the first usable version. The
  version numbers in the plan are milestones.
- **Choose the design that will still be right in a month** over a temporary bridge. If a step needs a
  temporary bridge, it needs the user's OK first.
- **Speed:** run locally only what the change needs ("What to run before a push", below; CI runs everything); merge with
  `gh pr merge --auto --squash --delete-branch` and start the next step from `main` once it merged.
- What does not change: protected `main`, one step = one issue = one PR, green CI, tests, ADRs, English, and the
  hard rules above.

## The user's log

It lives in the **installed Windows app**, 0.2.0 (Start menu "Life Stats", data in `%APPDATA%\LifeStats`, protected
like `data/`). `data/` holds the log from before 0.1.0, kept untouched as an extra backup. Nothing in this repository
opens either: the page keeps its own database in the browser, and the app in `%APPDATA%\LifeStats-dev` (ADR 0012).
Nothing built here reaches the installed app before 0.7.0, and nothing is installed on this PC. Do visual checks on the
demo (`npm run dev`, with `/?demo-days=150`), never on the real log.

## Commands (Windows, from the repo root)

```powershell
cd web; npm ci          # once per clone and after package-lock.json changes: the page's pinned tools
npm run dev             # the page with live reload on :5173, on its own database in the browser: the welcome screen the
                        # first time; http://localhost:5173/?demo-days=150 fills it with the demo
npm run check:quick     # before each push: types, and lint, formatting and tests of what differs from origin/main
npm run e2e -- e2e/log.spec.ts   # one screen in a real browser; without a name, all of them
npm run check           # types, lint, formatting, unit tests (Vitest) and build, as in CI
npm run perf            # speed on 5 years of made-up days

cd desktop; npm ci      # once: the pinned Tauri CLI
npm run dev             # the app from source as "Life Stats (dev)", on its own database in %APPDATA%\LifeStats-dev
cd src-tauri; cargo test   # Rust

git config core.hooksPath .githooks   # once per clone: turns on the personal-data check
```

**What to run before a push:** `check:quick` always. When a step changes a screen, also that screen's end-to-end spec.
`npm run check` whole when a change reaches everything (a tool, the tests' set-up, the data model). CI runs every suite
before a merge. Every suite and the tools on this PC: `docs/dev-setup.md`.

## The map

| Folder | What it is | Its rules |
| --- | --- | --- |
| `web/src` | The page: React, TypeScript, Vite (ADR 0010) | `web/src/CLAUDE.md`, for every file there |
| `web/src/repository` | The only way to the data (ADR 0002) | `web/src/repository/CLAUDE.md` |
| `web/src/model`, `db`, `backup`, `demo` | The rows, the drivers, export and import, the made-up log | `web/src/model/CLAUDE.md` |
| `web/src/metrics` | What a metric means: readings, goals, streaks, the ring | `web/src/metrics/CLAUDE.md` |
| `web/src/goals` | What a year goal means: progress, reached, the pace | `web/src/goals/CLAUDE.md` |
| `web/src/log`, `missing` | The Log and the days to fill in | `web/src/log/CLAUDE.md` |
| `web/src/editor`, `templates` | Making, editing, pausing and deleting a metric | `web/src/editor/CLAUDE.md` |
| `web/src/stats`, `records` | Stats, its cards and their records | `web/src/stats/CLAUDE.md` |
| `web/src/correlations` | How your metrics move together | `web/src/correlations/CLAUDE.md` |
| `web/src/timeline` | Life events and the months in numbers | `web/src/timeline/CLAUDE.md` |
| `web/src/timeline/goals` | The year goals on the page: what they say, and their screens | `web/src/timeline/goals/CLAUDE.md` |
| `web/src/settings` | Settings and its screens | `web/src/settings/CLAUDE.md` |
| `web/src/shell` | The frame: header, bar, address, messages, movement | `web/src/shell/CLAUDE.md` |
| `web/src/parts`, `components`, `icons` | What every screen is made of | `web/src/parts/CLAUDE.md` |
| `web/src/charts` | Our own SVG | `web/src/charts/CLAUDE.md` |
| `web/e2e` | The app in a real browser | `web/e2e/CLAUDE.md` |
| `desktop` | The Windows app, Tauri 2 | `desktop/CLAUDE.md` |
| `tools` | `draw-icon.ps1`, and one-off scripts for the user's own data: run with Node (ADR 0014), dry run first, backup before writing | here |

**Before changing a screen** read `docs/specs/design.md`, the file of that screen in `docs/specs/design/` (its table says which; the text wins
over the pictures) and its guide.

## Where each kind of fact goes

Each fact has one place, so this file doesn't grow: `web/src/guides.test.ts` holds it to 200 lines and 12,000
characters, and each guide to 8,000.

| What | Where |
| --- | --- |
| What the app does for the user, the config, how the numbers work | `README.md` |
| The tools on this PC and every suite | `docs/dev-setup.md` |
| A decision and why | `docs/adr/`, its index in `docs/adr/README.md` |
| How a screen looks and behaves | its file in `docs/specs/design/`; what every screen shares, `docs/specs/design.md`; how the creator works, `docs/specs/metric-creator.md`; how the year goals work, `docs/specs/year-goals.md` |
| A number the app chooses for everyone | `docs/specs/app-numbers.md` |
| A rule, a trap or a reason of a folder's code | that folder's `CLAUDE.md` |
| What one file does | its first comment, never a guide |
| What is being built, and what is still open | the phase's file in `docs/plans/`; what waits for 0.7.0, `docs/plans/before-0.7.0.md` |
| A finished plan, and how things were | `docs/archive/`: nothing to read before new work |
| What changed for the user | `CHANGELOG.md` |

## Where it's going

Phase 4 replaced the Python server with a local SQLite database on each device, on a data model built once for
every later phase (ADR 0012, 0013, 0014). From Phase 10, PowerSync syncs it with Supabase in the EU
(ADR 0001, 0002, 0005); Capacitor brings mobile (ADR 0004). The `v0-python` tag holds the server, its tests and its
data folder's format. Until a plan step builds a piece, what is in the repository is what exists.

## Working

- **A whole phase handed over in one prompt:** use the skill `work-a-phase`.
- **English** for code, comments, commits, issues, PRs and docs.
- **Conventional Commits**: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:` (optionally `test:`).
  Example: `feat: add the Repository interface`.
- **Branches**: `<type>/<phase>-<step>-<short-name>`, for example `feat/2-3-tauri-window`.
- **One plan step = one issue = one branch = one PR.** Issue: label `plan-step`, milestone = the phase. PR: tests
  green, body says `Closes #N`, **squash merge**.
- **A change of how a folder works updates its guide in the same PR.**
- Code style follows what is there: small functions with a docstring or comment saying _why_; plain-language
  error messages a user can act on; no new dependencies without an ADR.
- **Each package of `web/` is pinned to one exact version**, with its line in the table of ADR 0010 (tools) or 0012
  (storage), also when its version changes: `project.test.ts` checks it.
