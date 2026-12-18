# Development setup

The development environment for Life Stats, as checked on 2026-12-14.

- **Machine:** Windows 11 Home (10.0.26300)
- **Shells:** PowerShell 5.1 and Git Bash
- **Package manager:** `winget` is available, so the install commands below use it

## Required tools

| Tool | Needed for | Required version | Installed version | Status | Install command if missing |
|---|---|---|---|---|---|
| git | everything | any recent | 2.53.0.windows.3 | OK | — |
| Python (`py` launcher) | the server, its tests | 3.9+ (3.13 to build the server exe) | 3.13.7 (3.12 also installed) | OK | — |
| `python` on PATH | — | optional | not on PATH | not needed | Use `py` instead |
| Node.js | the page (`web/`): its build and tests; the Tauri CLI | 22+ | v24.19.0 | OK | — |
| npm | comes with Node.js | — | 11.17.0 | OK | — |
| gh (GitHub CLI) | issues, PRs, releases | any recent, logged in | 2.106.0, logged in to github.com over HTTPS | OK | — |
| Rust (rustup, rustc, cargo) | the desktop app (Phase 2) | stable, `stable-x86_64-pc-windows-msvc` as default | rustup 1.29.3, rustc and cargo 1.100.1 | OK | `winget install --id Rustlang.Rustup -e`, then `rustup default stable-x86_64-pc-windows-msvc` |
| MSVC C++ build tools | linking the desktop app (Phase 2) | Visual Studio Build Tools 2022 or newer, "Desktop development with C++" | Build Tools 2026 (18.6), with the C++ workload and Windows SDK 10.0.26100 | OK | `winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"` (admin prompt) |
| WebView2 runtime | showing the desktop app's page | any | 158.0.4370.61 (ships with Windows 11) | OK | `winget install --id Microsoft.EdgeWebView2Runtime -e` |
| Tauri CLI | building the desktop app (Phase 2) | 2.x, pinned in `desktop/package.json` | 2.13.0 | OK | `npm ci` in `desktop/` (a project dependency, never installed globally) |
| Vite, React, TypeScript, i18next, ESLint, Prettier, Vitest, Testing Library, Playwright | the page and its tests (ADR 0010) | pinned in `web/package.json` | — | project dependencies | `npm ci` in `web\` (never installed globally) |
| PyInstaller | building `lifestats-server.exe` (Phase 2) | pinned with hashes in `tools/requirements-build.txt` | 6.22.3, in `.venv-build/` | OK | `py -3.13 tools\build_server.py` installs it |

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
| Python: the server, migrations, validation, import, the build and app config, the installer test's guards, release, the new model's schema | `py -m unittest discover tests` | 81 tests, all pass; each on a temp data folder, deleted when it ends (`tests/helpers.py`); the static-file tests use a small stand-in page, so they never need Node or a build |
| The page: types, lint, formatting, unit and component tests (Vitest), build | `npm ci`, then `npm run check`, in `web\` | 329 tests, all pass (checked in CI too); the test files of a worker share their modules (`isolate: false`), so each set-up fills the store itself (`seedStore`, `web\src\testing\`); the repository tests start `py lifestats.py` on a temp folder |
| The page end to end (Playwright) | `npm run e2e` in `web\` | 30 tests, all pass, on a demo server (port 8790); a test fails on any error in the page; uses Edge, already on Windows 11: nothing to download (checked in CI too) |
| The look, pixel for pixel, against `main` | `npm run visual:base` on `main`, then `npm run visual:compare` on the branch, in `web\` | 42 views (every tab, and the Log in compact rows), no pixel may differ (this PC only, never in CI) |
| Speed on a long log | `npm run perf` in `web\` | 5 tests on five years of the demo's made-up days (port 8791); prints the medians of 5 runs and saves `web\test-results\perf.json` (this PC only, never in CI) |
| Rust: the desktop app | `cargo test` in `desktop\src-tauri` | 24 tests, all pass |
| The app end to end | `powershell -ExecutionPolicy Bypass -File tools\smoke-desktop.ps1` | all checks pass |
| Install, uninstall, reinstall | `powershell -ExecutionPolicy Bypass -File tools\test-installer.ps1` | all checks pass (installs the app) |

The visual comparison proves that a change meant to be invisible (a refactor, the move to React) really is. It
takes pictures of every tab in each style, light and dark, on the demo, and compares them with pictures taken from
`main` on this PC (`web\e2e-baseline\`, gitignored, because fonts render differently on each system). Take the
pictures the same day you compare, since the demo data follows today's date: `git switch main`, `npm run
visual:base`, then switch to the branch and run `npm run visual:compare`. Each view that differs leaves its
expected, actual and diff pictures in `web\test-results\visual\`. The browser draws without the GPU for this (on the
GPU, colour gradients come out a little differently on each run) and redraws everything each time, never only a
part (otherwise the Log's rounded chips come out in one of two versions, #102). Each picture is taken with the page
held still (no animation or transition), so it doesn't depend on when it is taken. A change to how the pictures are
taken changes the pictures themselves: take the base with the change applied to `main` locally, uncommitted. The screenshots CI keeps with each pull request
(the "screenshots" artifact) are for looking at, not for comparing.

The speed check (`npm run perf`) is for a change meant to make the page faster: run it before and after, on this PC.
Its numbers follow the CPU's speed, which Windows' power mode changes several times over ("Best power efficiency"
held it at a fifth on 2026-12-10). Right before and after a run, time a fixed loop:
`node -e "let t=performance.now(); for(let i=0,s=0;i<1e8;i++) s+=i%7; console.log(performance.now()-t)"` takes
300 to 400 ms here at full speed; well above that, wait and run again. Tracing is off for it: recording a trace on
every action would be most of what it measures.

The Python tests print data-migration messages ("Converted yes/no values…"). These are expected output from the
migration tests, not failures. The test run leaves the working tree unchanged.

If every Vitest file fails at once with "Vitest failed to find the runner" (or "… the current suite"), the
terminal's folder starts with a lowercase drive letter (`c:\Programing\…`, as VS Code sometimes opens it): Vitest
then loads itself twice. Open the folder again with a capital letter (`cd C:\Programing\life-stats\web`) and run the
tests again.

VS Code may activate `.venv-build` (the build venv of `tools/build_server.py`) in its terminals, so `py` runs
the venv's Python. The tests work in it too: the ones that start a server use the real interpreter, because a
venv's `python.exe` on Windows is a launcher that starts the interpreter as a second process.

## Status

Every tool in "Required tools" is installed (re-checked 2026-12-14), and that day the Python, page, end-to-end,
visual and Rust suites passed. WSL and Docker come with Phase 9.

If a tool is "not recognized" in the VS Code terminal right after installing it, restart VS Code so new
terminals pick up the updated PATH.
