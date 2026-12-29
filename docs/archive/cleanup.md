> **Archived on 29 December 2026** (step E.3), as it was. Nothing in it is open. Its links and paths are those of then.

# Cleanup before Phase 4

**Status:** stopped on 2026-12-18 after C.9, when the project moved to rebuild mode (see CLAUDE.md). Done: C.P,
C.0–C.9, C.8b and #102. C.10–C.19 are closed as "not planned": what is still useful (`stats/` and `lib/` in files
with one job, the charts' plan in named steps, the speed work measured with `npm run perf`) is done inside the
phases that rewrite that code.

**Goal, in this order:**
1. Easy to understand, for a person and for an AI starting cold: any file found fast, one obvious place and one way
   for each thing, names that say what things are, small files with one job.
2. Fluid: the page feels instant on years of data, and the build and tests get faster.

Nothing visible changes, and no result changes: API, data formats, settings and every calculation stay the same.

## Resuming after a crash or in a new session

Read this file and CLAUDE.md, then `gh issue list --milestone "Cleanup (before Phase 4)" --state all`. The first
open issue, in the order below, is the next step; an unticked box here whose issue is closed only needs its tick.

## Rules for every PR

- One issue, one branch (named in the issue), one PR with `Closes #N`, squash merged once CI is green.
- `npm run visual:base` on main right before branching, `npm run visual:compare` on the branch, the same day: all 42
  views identical, pixel for pixel.
- `npm run check`, `npm run e2e`, `py -m unittest discover tests`, and `cargo test` when `desktop/` changes. No
  fewer tests, no assertion dropped; tests may be merged or rewritten.
- Before/after numbers in the PR (lines, files, and the times it is about); the box below ticked in the same PR.
- Shorter only when clearer: no clever one-liners, no nested ternaries.
- No new dependency. Lint, Prettier, the pre-commit hook and CI stay as they are or get stricter.
- `lifestats.py`, `demo.py`, `tools/` and `desktop/src-tauri/`: only dead code and leftovers (Phase 4 replaces the
  server and changes the sidecar). `web/src/model/` stays as it is (Phase 4 needs it).
- A bug found on the way gets its own issue and PR, with a test that fails without the fix: never a silent fix inside
  a cleanup PR.
- Never `data/` or `%APPDATA%\LifeStats`: measurements use the demo's made-up data.

## Baseline (main at 965f0be, 2026-12-10)

### Size

| Area | Files | Lines |
|---|---|---|
| `web/src` without tests (.ts/.tsx) | 64 | 8,302 |
| `web/src` tests (.test.ts/.tsx) | 35 | 3,766 |
| `web/e2e` and `web/test` | 13 | 759 |
| `web/src/style.css` | 1 | 3,077 |
| `web/src/locales` (en, es) | 2 | 1,256 |
| Python: `lifestats.py` 1,230, `demo.py` 88, `tools/` 323, `tests/` 1,531 | 13 | 3,172 |
| Rust (`desktop/src-tauri`) | 5 | 1,006 |
| PowerShell tools | 4 | 496 |
| Markdown (CLAUDE 220, README 267, ADRs 619, dev-setup 77, CHANGELOG 95, templates 58) | 21 | 1,356 |

- Exports: 379 in 62 modules (`web/src` without tests and `model/`). Most: `util.ts` 36, `data.ts` 34, `stats.ts` 26,
  `correlate.ts` 22, `corr/model.ts` 19, `records.ts` 18.
- Files over 300 lines: `records.ts` 442, `charts/timeSeriesPlan.ts` 398, `corr/CorrelationsPanel.tsx` 383,
  `stats.ts` 360, `stats/OverTime.tsx` 324. Root of `web/src`: 13 modules besides tests.
- Bundle: JS 439.11 kB (140.11 kB gzip), CSS 52.01 kB (10.52 kB gzip), `index.html` 1.64 kB.

### Build and test times (this PC)

| What | Time | Count |
|---|---|---|
| `vite build` | 0.7 s (2.0–2.3 s with `npx` start-up) | — |
| `npm run check` (types, lint, format, Vitest, build) | 56 s | — |
| Vitest | 9.9 s in check; 16–26 s alone (noisy: see below) | 35 files, 328 tests |
| Vitest `--isolate=false` | 22 s in the same noisy run | 328 tests pass |
| `npm run e2e` (build + Playwright) | 188 s (3.1 min) | 30 tests |
| `npm run visual:base` / `visual:compare` | 120 s / 121 s | 42 views; main against main: 0 differences, twice |
| `py -m unittest discover tests` | 11–18 s | 93 tests |
| `cargo test` (incremental) | 42 s | 24 tests |
| `lifestats-server.exe` start to `/api/health` (temp folder) | 0.8 s (1.3 s cold) | — |
| CI on main (#72), wall | 2 min 31 s | node 26 s, e2e 1 min 56 s, Rust 26 s |

Times on this PC swing with Windows' power mode: in "Best power efficiency" the CPU ran at about 20% for a while
(a loop of 10⁸ additions took 4.1 s instead of 0.3 s). Every before/after pair is measured back to back, with that
loop as a check before and after.

### Speed of the page on 5 years of data

Measured on the demo's own made-up data with `demo.DAYS = 1825` (1,749 logged days, 19 metrics; a temp folder the
demo deletes on stop), in Edge at 1280×900, median of 5 rounds. Load = from navigation to the view's content;
switch = from the click to the new view drawn plus two frames; long tasks = main-thread time in tasks over 50 ms.

| What | Time | Long tasks |
|---|---|---|
| Load to the Log | 2.87 s | |
| Load to Stats, All time | 5.62 s | |
| Load to Records | 3.69 s | |
| Switch to Stats | 0.80 s | 0.71 s |
| Switch to Records | 0.81 s | 0.73 s |
| Switch to Timeline / Missing data / Settings / Log | 0.41 / 0.42 / 0.43 / 0.43 s | 0.37–0.39 s |
| Stats: 3 months → 12 months → All time | 0.42 s, 1.83 s | 0.39 s, 1.81 s |
| Stats, All time: Day / Week / Month | 2.31 / 1.50 / 1.44 s | 2.52 / 1.48 / 1.36 s |
| Stats: back to 3 months | 0.21 s | 0.19 s |
| Correlations, All time: pick a pair / Next day / Same day | 0.08 / 0.21 / 0.16 s | 0 / 0.18 / 0.16 s |
| Log: one change (+ Coffee) | 16 ms | 0.37 s with its autosave |

**Where the time goes** (CPU profile of loading Stats on All time: 5.5 s of work):
- 40% is formatting: `fmtDate` (`toLocaleDateString` with options), `inputNumber` and `fmt` (`toLocaleString`
  with options). Each call builds a new `Intl` formatter: in Edge 63 µs per date and 16 µs per number, against 1 µs
  and 1.4 µs with a formatter made once.
- 21% is turning date strings into times and back (`toMs`, `fromMs`, `addDays`): about a million calls, so some
  loop walks the days far more often than it needs to.
- About 6% is one forced layout: OverTime reads `clientWidth` right after the whole page, with the 33,000-cell
  "Everything logged" table, is drawn.
- Any tab switch costs 0.4 s, even to Settings: all six views stay mounted and none is memoised, so every view
  (Records over all 5 years included) draws again on every switch and every save.

## The steps

Order: safest and most useful first (dead code, docs), then tests, structure, CSS, speed, release.

- [x] **C.P This plan** (#73).
- [x] **C.0 Stable `visual:compare` on Stats** (#71, bug). The over-time chart's labels move by a fraction of a pixel
  between some runs, so a zero-tolerance comparison can't be trusted on Stats. *Found:* not the width. A picture
  taken while the chart's columns were still growing in came out with greyscale text and bar edges a fraction of a
  pixel off, even with Playwright's `animations: 'disabled'`. *Fix:* the visual pictures are taken with animations
  and transitions switched off (`holdStill` in `e2e/views.ts`); the page itself is unchanged. A test takes Stats
  while it grows and once settled and wants the same picture (failed 3 of 3 without the fix, passed 5 of 5 with it);
  `visual:compare` passed twice in a row on the same page.
- [x] **C.1 Dead code in the page** (#74). `bindTips` (never called); `export` dropped from 8 names and 13 types only
  their own file uses (knip); the unused fields of `overTime()`'s result; `goalText`'s unused parameter; an
  always-true condition; the `data.ts` re-export and the `SETTING_VALUES` alias; the CSS that can't match (`h1`,
  `.meter .fill.f-neutral`, the `.notice` colours `.notice.error` overrides); comments naming files or steps that are
  gone. `format.test.ts` → `prettier.test.ts`. *Expect:* −100 to −150 lines. *Risk:* low. *Done:* −13 lines in 40
  files: most items were an `export` or a comment, which keep their line.
- [x] **C.2 Leftovers outside the page** (#75). `sidecar.rs` `port()`; `desktop/src/page.css` `.muted`;
  `icons/64x64.png`; `LEGACY_CONFIG` in `lifestats.py` (a root `config.json` from before `data/`; `.gitignore` keeps
  its lines); `tools/upgrade_config_phase1.py` with `tests/test_upgrade_config.py` and its README section (already
  run); stale comments. CHANGELOG [Unreleased] → Removed. *Expect:* about −500 lines. *Risk:* low. *Done:* −464
  lines; Python tests 93 → 81 (the tool's 13 go with it; a new one: a new data folder starts from the example).
- [x] **C.3 CLAUDE.md as a map; docs match the code** (#76). CLAUDE.md keeps where each thing lives, the commands and
  the hard rules, with each fact once; history and the "not built yet" list go (ADR index instead). README,
  `dev-setup.md` (counts, tools), the ADR index statuses and the issue/PR templates match the code; `docs/*.png` retaken
  from the demo. *Expect:* CLAUDE.md 220 → about 130 lines. *Risk:* none. *Done:* CLAUDE.md 220 → 153 lines (the
  hard rules, commands and phase process kept as they were); the six screenshots retaken on 2026-12-14.
- [x] **C.4 `npm run perf`** (#77). The speed measurement above as `web/e2e/perf.spec.ts` with its own Playwright
  config (5-year demo on port 8791, deleted on stop; not in CI), so every speed PR and Phase 4 measure the same way.
  *Risk:* none. *Done:* on 2026-12-15 it measured what the baseline did: within 7% on 17 of the 19 rows, and
  30–60 ms either way on the other two (switch to Log, back to 3 months). Playwright's trace is off in it: on, every
  action took 2–3 times as long. A run while the computer is busy gives numbers up to 10 times too high, so the CPU
  check before and after each run matters.
- [x] **C.5 One helper for the Python tests** (#78). `tests/helpers.py`: loading the module, temp folders that are
  deleted afterwards, starting the server and waiting for its port file, the HTTP helper, the old schema; now copied
  2–5 times. *Expect:* −80 to −120 lines, no temp folders left behind. *Risk:* low. *Done:* `tests/` 1,287 → 1,266
  lines (the helper's 102 included); a run left 57 folders in `%TEMP%`, now none (the server tests' databases are
  closed, so Windows can delete them). Same 81 tests.
- [x] **C.6 Shared fixtures for the page's tests** (#79). `memoryRepository(config)`, `seedStore()`, `fakeToday()`
  and the jsdom clean-up in one place (now in 5–11 files each); one "every kind of metric" config instead of two;
  e2e `resetLook()` and `choose()` shared. *Expect:* −150 to −250 lines. *Risk:* low. *Done:* `web/src/testing/`
  (`config.ts`, `fixtures.ts`, `clock.ts`, and `setup.ts`, which Vitest runs before each file); the Log tests' config
  is the only one, with the gym now required so the repository contract can skip two metrics; e2e `resetSettings()`
  (every setting, not only the look) and `choose()`. −41 lines (+303 −344): each copy was a few lines. 329 tests (one
  more: the import check of `clock.ts`).
- [x] **C.7 Vitest without per-file isolation** (#80). `isolate: false` once every set-up resets the store; kept only if
  5 runs in a row pass. *Expect:* about −7 s. *Risk:* medium (state shared between files). *Done:* kept: 5 runs in a
  row passed (329 tests each). `vitest run` took 26.2 s on main and 21.8 s with it (medians), a fifth less, measured
  back to back while Windows' power mode held the CPU at about 60% ("Best power efficiency"); to retake at full speed.
- [x] **Stable pictures of the Log** (#102, bug found during C.6 and C.7). `visual:compare` twice saw the Log's
  category chips differ by a few dozen pixels on a page identical to main's. *Found:* the category bar sticks to the
  top, so Edge draws it apart from the page; a full-page picture makes the window as tall as the page, and Edge then
  redrew only part of what was there (partial raster), leaving the chips' rounded edges, and in Daylight a "0 / 4
  done" pill, in one of two versions. *Fix:* the visual comparison's Edge runs with `--disable-partial-raster`; the
  page is unchanged. A test takes four pictures of the Log in a row and wants them identical (on the demo the first
  differed from the next in all 26 tries at full speed without the switch); with the switch all 42 views gave one
  picture each, at full speed and with the CPU slowed four times.
- [x] **C.8 `records/`** (#81). `records.ts` → `records/calc.ts` (series, streaks, best periods) and
  `records/rows.ts` (what each record says, with today's `records/view.ts`). *Risk:* low. *Done:* a pure move; the
  tests follow it (`calc.test.ts`, `rows.test.ts`, their shared series in `records/fixtures.ts`), 25 tests and 92
  checks as before. Code 629 → 647 lines (longer headers and import lists), tests 427 → 421 with the fixtures; the
  root of `web/src` has 11 modules instead of 12.
- [x] **C.8b One function per kind of metric** (#106). `metricRecords` (140 lines, nested conditions) → one function
  per kind of metric, after a test that pins every metric's records (the demo's five years for a fixed day, and the
  test config). Its own PR, so C.8 stays a pure move and this can be reverted alone. *Risk:* low. *Done:*
  `records/pinned.test.ts`, written and passing before the split, writes every metric's rows for five scopes of the
  demo's five years (made by `demo.py` for 15 Dec 2026, `web/test/demo-five-years.mjs`) and four of the test config
  with a yes/no counted plainly and nights over a threshold added, 861 lines in `records/__snapshots__/`; the split
  left them unchanged. `metricRecords` now picks one of five functions (levels, habits, plain yes/no, totals,
  averages), and the averages' parts each have a name; the nested ternary for a streak's line became `streakLine`.
  Longest function 142 → 21 lines; `rows.ts` 287 → 377 lines (a named, commented function per kind); tests 330 → 332.
- [x] **C.9 `correlations/`** (#82). `corr/` → `correlations/`: `maths.ts` and `words.ts` (from `correlate.ts`),
  `pairs.ts` (from `corr/model.ts`), `selection.ts`; `CorrelationsPanel.tsx` split into findings, matrix and pair
  detail; the scatter's axis → `charts/scatterPlan.ts`, so `charts/` stops importing a view. *Expect:* no file over
  200 lines. *Risk:* low. *Done:* `linkWords` and `signedStrength` became `linkWords(r, 'sentence' | 'label')`, after a
  test that pins both forms for every strength and sign in English and in Spanish; `medianSplit` gives numbers only
  (the words for its rule are in `words.ts`), and the scatter gets its slope and median line from the pair it draws,
  so nothing in `charts/` imports from a view. `CorrelationsPanel.tsx` 383 → 83 lines plus `Findings.tsx`,
  `Matrix.tsx` and `PairDetail.tsx`; what a link could mean is in `meanings.ts`. Code 1,193 → 1,210 lines in 11 files
  instead of 5; the largest file in `correlations/` has 176 lines. Tests: `model.test.ts` split by module (its 9
  tests and 39 checks are now 11 tests in `pairs`, `words`, `meanings` and `charts/scatterPlan`, two of them split
  in two), plus the 11 cases of the link's words. Not met: `charts/Scatter.tsx` 217 → 226 lines (the slope and
  median as props); its two charts share their dot and axis title, so splitting it is left for C.13.
- [ ] **C.10 `stats/` in files with one job** (#83). `stats.ts` lines 211–360 → `stats/buckets.ts`; `panels.tsx` →
  one file per panel; OverTime's `chartProps` → `series.ts`; `tables.ts` → `cells.ts`; `series.test.ts` per module.
  *Risk:* low.
- [ ] **C.11 `lib/`** (#84). `util.ts` → `lib/dates.ts` and `lib/numbers.ts`; a metric's value helpers (from
  `data.ts`) → `lib/metrics.ts`; `stats.ts` lines 23–209 → `lib/summary.ts`; exact duplicates merged (`nameOf` ×4,
  unit suffix ×5, error text ×5, event order ×2, day check ×2, standard deviation ×2, clamp ×10, dates in
  EventCard, the event length limits ×3). *Expect:* −80 to −150 lines. *Risk:* medium (many imports; TypeScript
  catches them).
- [ ] **C.12 The store and the page frame** (#85). `data.ts` → `store.ts`; `App.tsx`, `nav.ts` and the motion helpers
  → `shell/`; one small listener helper instead of five hand-written ones. *Risk:* low.
- [ ] **C.13 The over-time chart's plan in named steps** (#86). `timeSeriesPlan.ts`'s 300-line function → y-scale,
  columns and x labels as named helpers (`charts/scale.ts`, shared with the scatter). *Risk:* low.
- [ ] **C.14 style.css next to each view** (#87). `style.css` becomes the ordered `@import` list; `styles/` holds the
  tokens, base, shared pieces, motion and narrow screens; each view's CSS sits in its folder. First commit: the built
  CSS is byte for byte main's. Then the token-level repeats go (18 accent lines equal to the mode defaults, the font
  selector pairs, the copied compact list box). Still plain CSS with tokens (ADR 0003, 0010). *Expect:* −60 to −120
  lines, no CSS file over 650. *Risk:* low for the split, medium for the repeats.
- [ ] **C.15 Speed: reuse the formatters** (#88). One `Intl` formatter per language and options, made once, for
  `fmtDate`, `fmt`, `inputNumber`, `fmtTime`, `fmtR`: 40% of the Stats load. *Expect:* Stats on All time from
  5.6 s to about 3.5 s. *Risk:* low.
- [ ] **C.16 Speed: hidden tabs don't recalculate** (#89). A view that isn't open keeps what it drew; an open view
  recalculates only when its inputs (log, config, week start, language, today, its own choices) change. *Risk:* medium.
- [ ] **C.17 Speed: opening Stats or Records** (#90). The log is still reloaded, but the store only changes (and the
  views only redraw) when the days changed; starting on Stats or Records loads the log once. *Risk:* medium.
- [ ] **C.18 Speed: what the profile still shows** (#91). Memoise only what the profile names after C.15–C.17 (the
  loop that walks the days a million times, the Everything logged table, the cards, the correlation grid); the Log's
  reminder reads its 7 days only. A PR with no
  measured gain is dropped. *Risk:* medium.
- [ ] **C.19 Version 0.2.1** (#92). The version in its 5 files and lockfiles, the CHANGELOG, the installer for a check
  by hand, then the tag and the release.

## The layout after C.8–C.14

```
web/src/
  main.tsx  i18n.ts  types.ts  store.ts  useStore.ts  globals.d.ts  style.css (@import list)
  shell/         the page frame: App, tabs, the address, navigation, motion
  lib/           calculations several views share, with no DOM: dates, numbers, metrics, summary
  styles/        CSS every view shares: tokens, base, shared pieces, motion, narrow screens
  log/ stats/ correlations/ records/ timeline/ missing/ settings/
                 one folder per view: its calculations, its components and its CSS
  charts/  components/  repository/  model/  locales/
```

## Left alone, and why

- Restructuring `lifestats.py`, `demo.py`, `tools/` or `desktop/src-tauri/`: Phase 4 replaces the server (step 4.6)
  and changes the sidecar.
- The v1 achievements migration and `old_goals` in the server: an old data folder can still be imported.
- `web/src/model/`: Phase 4 builds on it as it is.
- The royal accent's light block that repeats the mode default: `tests/test_server.py` requires it.
- The card surface repeated in 12 rules: grouping them changes the cascade, and hover states aren't in the pictures.
- Virtualising the Everything logged table: it would change what the page holds (find in page, for one).
- react-i18next: kept (decided 2026-12-10).
- The server's tracebacks when the page drops a request: a bug, #93, outside this milestone.
