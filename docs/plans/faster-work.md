# Faster work (before Year goals)

**Goal:** every later chat reads less and waits less, with the same quality or better. No feature changes, and nothing a
user can see. A step that would lower the quality isn't done, and this file says why.

## Rules of this phase

1. The hard rules of `CLAUDE.md` stay word for word.
2. **Nothing is lost.** Every rule, warning and reason that leaves a file gets a new place. Only two things may go: a
   repetition of what stands elsewhere, and a description of something that no longer exists.
3. **The built app stays identical:** at the end of every step, the files of `web/dist/assets/` have the hashes below, on
   the same computer. If one differs, the step stops until it is known why.
4. No test is deleted, skipped or made weaker, and their count never goes down.
5. No refactoring of the TypeScript code, no new dependency, no version change.

## The steps

One issue, one branch and one PR each, in this order (milestone "Faster work (before Year goals)"). The checks come
second, so the steps after them wait less for GitHub.

- [x] **E.1** Measure (#354)
- [x] **E.4** The checks, on GitHub and on the PC (#355)
- [x] **E.2** The map and the guides (#356)
- [x] **E.3** The documents (#357)
- [x] **E.5** The styles by screen (#358)
- [x] **E.6** Measure again (#359)

## Before and after

### What a chat reads

In bytes, as git stores the files.

| When | Before (a1b0660) | After |
| --- | --- | --- |
| At the start: `CLAUDE.md` | 52,721 | 9,498 |
| Before changing a screen: that, `design.md` (146,879) and `redesign.md` (155,455) | 355,055 | 65,303 to 132,483, by screen (below) |

After, it is `CLAUDE.md` (9,498), the guide of `web/src` (7,626), the folder's own guide, `design.md` (43,356) and the screen's files in
`docs/specs/design/`:

| Screen | Bytes | Of what it was |
| --- | --- | --- |
| Timeline | 65,303 | 18% |
| Settings | 67,132 | 19% |
| The frame and the welcome screen | 69,516 | 20% |
| How your metrics move together | 76,897 | 22% |
| Making and editing a metric | 77,289, and the section of `metric-creator.md` its guide names | 22% |
| The Log, with the ring | 101,049 | 28% |
| Stats, all of it | 132,483 | 37% |

### What a PR waits for, on GitHub

The median of the last 20 runs that finished, passed or failed (27 and 28 December 2026), and the shortest and longest. After: the
9 runs since the split (29 December 2026). `e2e` goes from its first machine's start to its final job's end.

| Job | Before | After |
| --- | --- | --- |
| `e2e` | 23 min 9 s (20:42 to 26:14) | 6 min 5 s (5:20 to 8:11, and once 19:49) |
| `desktop (windows)` | 3 min 15 s (2:32 to 3:53) | 2 min 58 s (2:30 to 3:27) |
| `node` | 2 min 52 s (2:10 to 3:41) | 2 min 58 s (2:17 to 3:41) |
| `personal-data` | 6 s (4 to 8) | 5 s (5 to 7) |
| The whole run | 23 min 21 s (20:50 to 26:27) | 6 min 11 s (5:26 to 8:17, and once 19:54) |

Before, only `e2e` made a PR wait: about 40 s got the machine ready and the rest was the 276 tests, one after another.

**The run of 19 min 49 s** was one machine of eight: Ubuntu's mirror gave it the fonts and libraries of Chromium at 21 kB a second, for 17
minutes. Another took 4 min 40 s for the same in another run, where the rest took under 40 s. No test failed: the next push to `main` stopped that run, and its own passed.

### On this PC

Windows 11, Intel i5-12450H (8 cores, 12 threads), plugged in. The fixed loop of `docs/dev-setup.md` read 110 ms before
these runs and 175 to 195 ms right after a heavy one, so the processor slows down as it warms up: a difference under a
quarter says nothing.

| Check | Before | After | The old code again, right beside the new |
| --- | --- | --- | --- |
| Types (`tsc`) | 9 s | 15 s | 16 s |
| Lint (ESLint) | 18 s | 21 s | 23 s |
| Formatting (Prettier) | 15 s | 14 s | 14 s |
| Unit tests (Vitest): 2,617 in 179 files, now 2,642 in 183 | 3 min 23 s, one test out of time (below) | 3 min 4 s, all passed | 3 min 1 s, all passed |
| End-to-end tests (Playwright), 276 | 36 min 17 s, all passed | 41 min 43 s at reduced speed, all passed | |
| Rust tests, 18 | | 23 s with compiling, all passed | |
| Build (Vite) | 4 s | 3 s | 3 s |
| **Before a push, a change of one component** | `npm run check`, all of the above but the end-to-end and Rust tests: about 4 min | `npm run check:quick`: 41 s | |
| **Before a push, a change of a document** | the same | `npm run check:quick`: 25 s | |

After was measured on 29 December, with the loop at 106 ms at the start and 150 to 173 ms after it. The code is the same, so the
time of each tool is too: what changed is how much of it a change needs. The end-to-end tests ran while Windows held the
processor at 2 GHz (the loop at 380 ms before them and 204 ms after).

**One test ran out of time here:** "every goal the creator can make" in `web/src/metrics/total.test.ts` has 60 s, and
takes longer while every core of this PC is busy with another file. It passes alone and on GitHub. It was so before this
phase.

## The built app, for rule 3

The SHA-256 of what `npm run build` made from `main` at a1b0660 on this PC. Only builds in the same folder can
be compared: the icons go into the script as text, with the line endings they have on the disk. Windows writes CRLF and
GitHub LF, and in this folder one icon, `arrow-left-right.svg`, has LF (a new copy of the repository on this PC gives
another script, which differs in that icon alone).

```
2dc790444a1a687e86cdaab0b7ebf8df3acfe0bdf4a42b8eb3a315015f99cd52  index-H-wNQli2.js
25788d3e06a2a29068dc122215654da9fa5aba884dcfe9a44fc00efda786cbad  index-yqP1GFCi.css
179b9ead9276152427a51ff88a9e670fb35a13ff432713f9fdf0a4788ecdb3b5  sqlite3-1OfyVWLO.wasm
eb5538f9486db2560d141988cb7fc41dbe28e543059cb5930527763f1752bfa9  sqlite3-opfs-async-proxy-DZfWh9lZ.js
5032c4cf16c7d6bed14d28867ef92037b5a5ca495028453cf858e90512beea90  worker-BRnQjfxu.js
```

## Left for later

Nothing here waits for a decision of this phase. Each would be a step of its own, with the user's OK.

- **`metric-creator.md`, 72,310 bytes,** is the longest document left. It says how the creator works, by the step that built each
  thing, so dividing it means reading all of it. Until then the guide of `editor/` names the section for each thing.
- **`design.md`, 43,356 bytes,** is read before every screen. Its part about icons, 7,860, is mostly for whoever adds one.
- **A slow machine on GitHub.** Each part of the end-to-end tests downloads Chromium's fonts and libraries from Ubuntu's mirror. Twice
  in 72 machines it was slow. Starting that download again after a minute, or keeping a copy on GitHub, would help; neither could
  be tried here, because the slowness can't be provoked.
- **Tests that run out of time on this PC** when it is slow and every core is busy: `total.test.ts`, `ring.goals.test.ts`,
  `PairDetail.test.tsx` and `imports.test.ts`. They pass alone and on GitHub. Giving them more time would be enough.
- **The longest end-to-end test,** every view and dialog in Spanish at 1280 px in the 8 looks, takes 2 to 3 minutes and can't be
  divided between machines. With each look as a test of its own, more machines would help again.
- **The smallest text** is 12 px in `design.md`, and 11 px in twelve places of the app: a choice for the user ("Still open", there).

## What moved in E.2

The old file is `git show a1b0660:CLAUDE.md`. "Guide" is the `CLAUDE.md` of that folder. **"Its own comment"** means that the
fact stood in the first comment of the module it is about too, so the copy went and the original stays.

| In the old `CLAUDE.md` | Now |
| --- | --- |
| What the app is, and what is where | Root: the first lines, and "Where each kind of fact goes" |
| "The Redesign is built, and waits for the user's check by hand" | Gone: the user has checked it |
| Read `design.md` and `redesign.md` before changing a screen | Root, under the map: `design.md` and the screen's guide. `redesign.md` is E.3's |
| Hard rules | Root, word for word |
| Rebuild mode | Root. Gone: that `visual:base` and `visual:compare` are retired, since nothing by those names is left |
| Commands | Root. `--data <folder>`: guide of `desktop`. What each suite covers and its ports: `docs/dev-setup.md`, and the comments of both Playwright configs |
| The user's log, `data/`, and what opens neither | Root, "The user's log" |
| The Python server is gone | Root, "Where it's going" |
| `desktop/`: the commands, the folders, debug builds, the installer, the version, `release.yml` | Guide of `desktop` |
| `web/`: strict TypeScript, Prettier | Guide of `web/src` |
| `style.css`, `colors.ts`: tokens, palettes, text sizes, the 8 colours, the contrast | Guide of `web/src`, "Colour and size" |
| The frame: `main.tsx`, `App.tsx`, `shell/`, `nav.ts` | Guide of `shell`. What each file draws: its own comment |
| `motion.ts`, `press.ts` | Guide of `shell`, "Movement" |
| The data: what the `Repository` promises, method by method | Guide of `repository`: what surprises. The rest: the comments of `types.ts` and of the planners |
| `start.ts`, the origin, `startDemo`, `startOwn` | Guide of `repository`, "Starting" |
| `contract.test.ts`, `editing.test.ts`, `combinations.test.ts` | Guide of `repository` |
| SQLite in a worker, the lock, the native file | Guide of `model`, "db/" |
| `data.ts`: the store, what a change drops, `everLogged`, `loggedAtAll`, `sameDayLogs`, `groupedDefs`, `activeGroups`, `marksEvents` | Guide of `web/src`, "The data"; `marksEvents`: guide of `timeline` |
| `backup/` | Guide of `model`, "backup/" |
| `demo/` | Guide of `model`, "demo/" |
| `stats.ts` | Guide of `stats` |
| `metrics/` | Guide of `metrics`. What each file works out: its own comment |
| `lastDays.ts` | Its own comment |
| `log/`: Done, the queue, the open row, the cards, the lists, "Next", skips, pauses, Stats and back | Guide of `log`. What each component draws: its own comment |
| `editor/`: the form, the goal, a blank day, what an edit says, menus, History, deleting | Guide of `editor`. What each screen shows: its own comment |
| `settings/` | Guide of `settings` |
| `stats/`: ranges, one number in one place, what isn't drawn until it is needed, the "i" | Guide of `stats`. What each part draws: its own comment |
| `correlations/` | Guide of `correlations` |
| `records/` | Guide of `stats`, "records/" |
| `timeline/` | Guide of `timeline` |
| `missing/` | Guide of `log`, "The days to fill in" |
| `charts/` | Guide of `charts` |
| `components/`: `CardBoundary`, `Steady`, `useModal`, dragging | `CardBoundary`: guides of `web/src`, "Every screen", and of `shell`, "Errors". The rest: guide of `parts` |
| What every screen keeps to: the parts, Undo or a question, the bar's room, what is typed and not saved | Guide of `web/src`, "Every screen" |
| The tools of `web/` pinned to one version, each in ADR 0010 | Root, "Working" |
| `templates/` | Guide of `editor`, "templates/" |
| `icons/` | Guide of `parts`, "icons/" |
| `model/`, `db/` | Guide of `model` |
| `parts/` and the developers' page | Guide of `parts` |
| Words: `t()`, `data-user-text`, what a template's words do | Guide of `web/src`, "Words" |
| Adding a setting value | Guide of `web/src` |
| `tools/` | Root, in the map |
| Tests: the page's, their set-up, `fuzz.test.tsx` | Guide of `web/src`, "Tests"; `testing/metric.ts`, `goals.ts` and `extremes.ts`: guide of `metrics` too |
| Tests: end to end | Guide of `web/e2e` |
| Where it's going | Root |
| Working a whole phase | The skill `work-a-phase`. It asks for the index of the ADRs and those the phase touches, not all of `docs/adr/` |
| Conventions | Root, "Working" |

New in E.2, and not in the old file: which spec to run for what (guide of `web/e2e`), where each kind of fact goes (root), and
`.claude/settings.json`. Tried on made-up folders on 29 Dec 2026, its rules stop Read, Edit, Write, Grep, Glob, and the file commands of both
shells (`cat`, `head`, `ls`, `>`, `Get-Content`, `Set-Content`…), in capitals or not. They don't stop `node -e` opening the file itself, nor
`grep -r` from the root. A rule for `web/dist` also stopped `sha256sum` and `Get-FileHash` there, so there is none.

## What moved in E.3

The old files are `git show a1b0660:docs/specs/design.md` and `git show a1b0660:docs/plans/redesign.md`. The paragraphs were moved as they were,
by line, and not written again. Where a later decision changed an earlier one, the later one stays, checked in the code when in doubt.

| In the old `design.md` | Now |
| --- | --- |
| How to work, the look, what a ring says, every number belongs to the user, menus, the calendar, the app's own questions, the parts, movement, icons | `docs/specs/design.md` |
| How a ring is worked out: each kind of goal, days, limits, the first period | `design/ring.md` |
| A period that is over, two picked dates | `design/judging.md` |
| Answering on the Log, an open row, "Done", "+1", yes or no, the streak, the bar, from the ring to Stats, metrics without a goal | `design/log.md` |
| The first days of a new user | `design/welcome.md` |
| The main chart, the range, two dates, the "i" | `design/stats.md` |
| Amounts, the goal on the chart, one colour, yes or no, levels, a year, reading with the mouse | `design/charts.md` |
| The cards follow the range, the card that turns | `design/stats-cards.md` |
| Months at a glance, By weekday, How your metrics move together | `design/stats-patterns.md` |
| Timeline; Settings | `design/timeline.md`; `design/settings.md` |
| The creator, the card that edits, History, deleting and pausing | `design/creator.md` |
| The app before the Redesign, what was deleted and moved, what the code needed, the conflicts between sources, how the design got here, the sources, the answered questions | `docs/archive/design-history.md` |
| The questions still open | "Still open" at the end of `design/log.md`, `stats-cards.md` and `timeline.md`; "Still to try" in `design.md` |

| In the old `redesign.md` | Now |
| --- | --- |
| All of it, word for word | `docs/archive/redesign.md`: the steps, the safety lists, the risks, the lists to check by hand, the speed before and after |
| "Decided on the way", 65 blocks: what still rules a screen | The file of that screen in `docs/specs/design/`, mostly under "Its finer points" |
| "Decided on the way": what is only about the code | Not copied: it stands in the comment of its module or in its folder's guide |
| "The app's own numbers", 'Where "So far" has no line' | `docs/specs/app-numbers.md` |
| "To look at again before 0.7.0" | `docs/plans/before-0.7.0.md`, with what else waits for that version (ADR 0009, 0012, 0014, 0015) |

`cleanup.md` and `server-checklist.md` went from `docs/plans/` to `docs/archive/` as they were: nothing in them was open. 77 files of the page had comments
that named a section of `design.md`; each names the file it is in now, and `web/src/docs.test.ts` holds every link and every named section.

**Rules that a later one had replaced.** A reader who had written none of it found these pairs still side by side. In each, the app
the user checked follows the later one, so the earlier one went from the new files (it is in the archive):

| Said before | What the app does, and the files say now |
| --- | --- |
| Everything is saved without a "Save" button | One press on a tick, a word, a level or "+1" is stored at once; what is moved or typed waits for "Done" |
| Nothing ever opens over a menu or a dialog | The calendar and a question may |
| Grey means that the period is over, red that you can still do something | So on the Log. In Stats a range that is over can be amber or red |
| A passed limit stays "In progress" while its period runs | Only an average does: a total or a number of days is missed at once |
| 3, 6 and 12 months and All start with the metric | 12 months became the calendar year, which starts in January, as All does inside one |
| The average is of 7 days, 4 weeks or 3 months | 7 days by day; by week or month, each one's own |
| A choice of Week, Month, Year or All; the date picks one | Seven ranges; the date opens From and To |
| A phone's card has "So far" if both read well | A phone's card has the capsules alone |
| A "no" is a small dot in every range | On the card of a week it is a grey ring |
| The second colour marks the ideal alone | Also a pair that moves the opposite way |
| Lines between rows of 1 px; a bar of 16 px in a touch area of 44; "7:45" outside the rows | 1.5 px; 14 px in 48; "7 h 45" everywhere but on an axis and in the box typed in |

**One was left for the user, and nothing was changed:** `design.md` says that the smallest text is 12 px, and the app has 11 or 11.5 px in
twelve places. It is under "What later phases bring", as still open.

**What left without a new place, and why:** the sentences that said "not copied here" of a picture; the rules that a later step had already changed
(they are in the archive); and headings with nothing under them. Nothing that still holds.
