# Development setup

The development environment for Life Stats, as checked on 2026-12-14.

- **Machine:** Windows 11 Home (10.0.26300)
- **Shells:** PowerShell 5.1 and Git Bash
- **Package manager:** `winget` is available, so the install commands below use it

## Required tools

| Tool | Needed for | Required version | Installed version | Status | Install command if missing |
|---|---|---|---|---|---|
| git | everything | any recent | 2.53.0.windows.3 | OK | — |
| Node.js | the page (`web/`): its build and tests; the Tauri CLI | 22+ | v24.19.0 | OK | — |
| npm | comes with Node.js | — | 11.17.0 | OK | — |
| gh (GitHub CLI) | issues, PRs, releases | any recent, logged in | 2.106.0, logged in to github.com over HTTPS | OK | — |
| Rust (rustup, rustc, cargo) | the desktop app (Phase 2) | stable, `stable-x86_64-pc-windows-msvc` as default | rustup 1.29.3, rustc and cargo 1.100.1 | OK | `winget install --id Rustlang.Rustup -e`, then `rustup default stable-x86_64-pc-windows-msvc` |
| MSVC C++ build tools | linking the desktop app (Phase 2) | Visual Studio Build Tools 2022 or newer, "Desktop development with C++" | Build Tools 2026 (18.6), with the C++ workload and Windows SDK 10.0.26100 | OK | `winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"` (admin prompt) |
| WebView2 runtime | showing the desktop app's page | any | 158.0.4370.61 (ships with Windows 11) | OK | `winget install --id Microsoft.EdgeWebView2Runtime -e` |
| Tauri CLI | building the desktop app (Phase 2) | 2.x, pinned in `desktop/package.json` | 2.13.0 | OK | `npm ci` in `desktop/` (a project dependency, never installed globally) |
| Vite, React, TypeScript, i18next, ESLint, Prettier, Vitest, Testing Library, Playwright | the page and its tests (ADR 0010) | pinned in `web/package.json` | — | project dependencies | `npm ci` in `web\` (never installed globally) |

The Tauri sample app (`npm create tauri-app@latest`, vanilla template) was built and opened its window on this
PC with these versions on 2026-12-02, so Rust finds the 2026 build tools without the 2022 ones.

## Needed later (not blocking)

| Tool | Needed for | Required version | Installed version | Status | Install command |
|---|---|---|---|---|---|
| WSL + Linux distro | Phase 9 (Supabase on this PC) | WSL 2 | not installed | missing | `wsl --install` (admin terminal, then reboot; installs Ubuntu by default). Check with `wsl -l -v` |
| Docker | Phase 9 (Supabase on this PC) | Docker Desktop on WSL 2 | not installed | missing | `winget install --id Docker.DockerDesktop -e` (install WSL first) |

## Tests

Run these from the repository root:

| Suite | Command | Result |
|---|---|---|
| The page: types, lint, formatting, unit and component tests (Vitest), build | `npm ci`, then `npm run check`, in `web\` | 3470 tests, all pass (checked in CI too); `src/project.test.ts` holds the project's own rules (the app's config, one version everywhere, pinned tools, workflows, the icon), and `src/guides.test.ts` the size of `CLAUDE.md` and its guides, and the names in them, and `src/docs.test.ts` the links between the documents; every test file loads its own modules (`isolate: true`, which `project.test.ts` checks), so none depends on which ran before it; each set-up fills the store itself (`seedStore`, `web\src\testing\`), and after each test `testing/setup.ts` puts back the real clock, takes away what was drawn and switches the page back to English; a file that draws the whole page (`<App>`) has one test, since `App.tsx` starts the page once per module load; the repository's, the contract tests and the demo's run on SQLite WASM in memory |
| What a change needs before a push | `npm run check:quick` in `web\` | In place of `npm run check` while working. It looks at all that differs from `origin/main`: the branch's commits, what isn't committed, and new files. Types of the whole page; lint and formatting of the changed files; the tests the change reaches (Vitest's `related`), and always the ones that read files as text, which no import leads to. A change that reaches more than 40 test files runs only the tests beside it, and says so. It prints the failures and the totals, and fails when it can't tell what changed or when no test ran. A change of a screen also needs that screen's end-to-end test: `npm run e2e -- e2e/<screen>.spec.ts` |
| The page end to end (Playwright) | `npm run e2e` in `web\` | 319 tests, all pass: on the built page served by `vite preview` (port 8790), and `e2e/dev.spec.ts` on the Vite dev server (port 8792), as `npm run dev` serves it (StrictMode runs each effect twice there, and React may draw after the next frame: the creator, the editor and History must open and stay open, +1 taps count once each, a category's form gives the focus back to its row, the delete questions stay open, and a list's form keeps the focus on ↑ ↓); `e2e/colors.spec.ts` checks in all 8 looks (four palettes, light and dark) that every text, metric colour, goal sign and outline has its contrast where it is used; `e2e/parts.spec.ts`, on the dev server too, reads the contrast and the size of every part in every state from the developers' page (`/parts.html`), and that the built app doesn't have it; `e2e/other-version.spec.ts`, there too, writes a made-up database of another version into the browser and goes through its screen: the copy, the demo beside it, and a new start after two yeses; `e2e/log.spec.ts` moves a bar over its whole range, in English and Spanish, at 390 px and full width, and nothing beside its number may move, and presses every control of an open row with the mouse and with a finger; `e2e/amounts.spec.ts` reads an amount in the main chart by mouse, finger and keys, and no capsule may be under 3 px nor a label over its mark; `e2e/months.spec.ts` presses a month of Months at a glance and finds its days and its number in the main chart, and holds its names in place while a phone scrolls the year; `e2e/weekdays.spec.ts` shows every metric in the bars of By weekday at 360 px, in large text and in Spanish, and no number may be over another; `e2e/info.spec.ts` opens the "i" of the four parts of Stats, at 1280 × 900, in the smallest window and on a phone: all of it inside the window, every way of closing it, and the focus back on its button; `e2e/links.spec.ts` presses a link on a phone, whose pair must come into view, reads each drawing of a pair by mouse, keys and finger, jumps from the main chart to a pair over cards never drawn, and finds nothing past the panel’s edges with any kind of pair, at 360 px in Spanish; `e2e/cards.spec.ts` turns every card of Stats to its records, at 390 px and full width, and nothing around them may move; `e2e/sweep.spec.ts` opens every tab and dialog, and the welcome screen, in light and dark at 390 px and full width (nothing wider than the window, every control named, and nothing over the middle of one, each row of the Log open too; every dialog's buttons in a window of 720 × 520) and tabs through them with the keyboard (never into something hidden); `e2e/everywhere.spec.ts`, on the dev server, goes the same way through the app (`e2e/walk.ts`) and turns the page to Spanish at each stop, at 390 px and full width: no English left, nothing wider than the window or over a control; and at full width reads the contrast of every text and icon in all 8 looks; `e2e/drag.spec.ts` drags by the mouse and by the browser's own touch input (through CDP, so the handle's `touch-action: none` is what keeps the page from panning); `e2e/goals.spec.ts` goes through the year goals: their address, writing in one, one open, making one and changing it, its end, Back from every sheet, and a new day with the page open; `e2e/celebration.spec.ts` reaches one, however fast the presses come; `e2e/goal-extremes.spec.ts`, on the dev server, draws the longest names and the largest numbers a goal can have, down to 320 px with large text, and no letter may be cut; `e2e/menus-whole.spec.ts` opens every menu of the Log, Timeline, the year goals and Settings with its row at the top, in the middle and at the bottom of six windows, and every choice must be inside the window and take a press; `e2e/motion.spec.ts` presses in the middle of every movement, made ten times as long, also on what moves away under the mouse, and goes through every screen with “reduce motion” on, where nothing may move; every page is on Saturday 26 December 2026, whatever today is (`TEST_DAY` in `e2e/fixtures.ts`), so a week, a month and a year all have days behind them, and `E2E_DAY=2027-01-01` runs them on another day, to see how the app does there (tests that need several days in a range fail then); each test on a new database in its browser, filled with the demo (`e2e/fixtures.ts` opens `/?demo-days=150` first; `e2e/welcome.spec.ts` starts on an empty one, the welcome screen, with `test.use({ demoDays: null })`); a test fails on any error in the page; uses Edge, already on Windows 11: nothing to download (checked in CI too) |
| Speed on a long log | `npm run perf` in `web\` | 9 tests on five years of the demo's made-up days, made in the browser's database on the first load (`vite preview`, port 8791), with 200 year goals; `PERF_DAYS=365`, `PERF_METRICS=200` and `PERF_GOALS=20` ask for another log (the demo's metrics and goals repeated under numbered names); prints the medians of 5 runs and saves `web\test-results\perf.json`, each naming the log measured (this PC only, never in CI) |
| Rust: the desktop app | `cargo test` in `desktop\src-tauri` | 18 tests, all pass (checked in CI too, after building the page): the storage commands (types, a batch all or nothing, read-only queries, no transaction, ATTACH, PRAGMA or extension from the page, a second app refused), where the data goes (no build reaches `%APPDATA%\LifeStats`; `--data` refuses it and a folder holding a `tracker.db`), the navigation limits, the dev identifier and the window's size, never more than the screen; every test on temporary folders |

On GitHub the end-to-end tests run in 8 parts at the same time, each on a machine of its own (`e2e part (…)` in
`.github/workflows/ci.yml`). The job `e2e`, the one `main` requires, passes only if every part did and together they
passed every test once (`web/test/e2e-parts.mjs`). A part that fails keeps its report as `e2e-report-…`. A new Playwright
project needs its lines in that list: `web/src/checks.test.ts` says so.

The screenshots CI keeps with each pull request (the "screenshots" artifact) are there to look at when a change
alters how the page looks.

**The README's pictures** (`docs/*.png`) are of the demo in the evening: some of the day's answers given, and without the
demo's line on top. The Log and Timeline are in light, the rest in dark. Take them again when a change shows in one.

The speed check (`npm run perf`) is for a change meant to make the page faster: run it before and after, on this PC.
Its numbers follow the CPU's speed, which Windows' power mode changes several times over ("Best power efficiency"
held it at a fifth on 2026-12-10). Right before and after a run, time a fixed loop:
`node -e "let t=performance.now(); for(let i=0,s=0;i<1e8;i++) s+=i%7; console.log(performance.now()-t)"` takes
about 105 to 125 ms here at full speed (22 Dec 2026); on battery, or in a power mode that holds the CPU at 2 GHz,
it reads 340 to 700 ms or more: wait and run again, or compare only runs made back to back. Copy the loop as it is:
with `s` declared before the `for`, V8 runs it many times slower (about 3,000 ms where this one read 350, 25 Dec 2026).
Tracing is off for it: recording a trace on every action would be most of what it measures.

**A note for Phase 7** (measured at the end of Phase 5, on 200 metrics over one year, `PERF_DAYS=365` and
`PERF_METRICS=200`, at reduced speed: the loop read 343 to 370 ms): Stats over 12 months took 4.4 s to draw, and
the correlations about 5 s (5.0 s with the next day, 2.5 s on the same day). After session 3a of the Redesign, at the same
speed, a year takes 0.6 s and the correlations 0.9 s (0.5 s on the same day). What is still slow with 200 metrics is
opening the grid of all pairs: 4.9 s. Every measure is in `docs/archive/redesign.md`.

`npm run check:quick` works from any terminal. With the other commands, if every Vitest file fails at once with
"Vitest failed to find the runner" (or "… the current suite"), the terminal's folder starts with a lowercase drive
letter (`c:\Programing\…`, as VS Code sometimes opens it): Vitest then loads itself twice. Open the folder again with
a capital letter (`cd C:\Programing\life-stats\web`) and run the tests again.

Python is no longer needed (ADR 0014). It is still installed on this PC (3.13.7 and 3.12), with the old server
build's `.venv-build/`, `build/` and `dist/` in the repository folder: `.gitignore` keeps them out, and they are
safe to delete. If VS Code still activates `.venv-build` in its terminals, delete that folder.

## Status

Every tool in "Required tools" is installed (re-checked 2026-12-14). On 2026-12-20 the page, end-to-end and Rust
suites passed. WSL and Docker come with Phase 9.

If a tool is "not recognized" in the VS Code terminal right after installing it, restart VS Code so new
terminals pick up the updated PATH.
