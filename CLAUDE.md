# Life Stats

A private, local log of daily numbers (sleep, habits, mood, anything the user defines) with stats, records,
streaks and a timeline of life events, on the user's own computer. Elsewhere, each in one place: what it does for
the user (features, config format, how the numbers work, the API) in `README.md`; the tools on this PC and every
test suite in `docs/dev-setup.md`; the decisions in `docs/adr/README.md`; the designs of features being built in
`docs/specs/`; plans in progress in `docs/plans/`. **The Redesign is built, and waits for the
user's check by hand:** the look, the goal ring and every screen are in `docs/specs/design.md` (its text wins over its
pictures), one look with four palettes is ADR 0020, and what is built, decided on the way and still open is in
`docs/plans/redesign.md`. Read both before changing a screen.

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
- **Speed:** before a commit run `npm run check:quick`, and when a step changes a screen also that screen's
  end-to-end test (`npm run e2e -- e2e/<screen>.spec.ts`); CI runs everything. Merge with
  `gh pr merge --auto --squash --delete-branch` and start the next step from `main` once it merged.
- What does not change: protected `main`, one step = one issue = one PR, green CI, tests, ADRs, English, and the
  hard rules above.

## Commands (Windows, from the repo root)

```powershell
cd web; npm ci                     # once per clone and after package-lock.json changes: the page's pinned tools
npm run dev                        # the page with live reload on :5173, on its own database in the browser (the demo)
npm run build                      # web/dist/, the built page
npm run check:quick                # before each commit: types, and lint, formatting and the tests of what differs from
                                   # origin/main (test/check-quick.mjs); only failures and totals are printed
npm run check                      # types, lint, formatting, unit tests (Vitest) and build, as in CI
npm run e2e                        # build, then end-to-end tests (Playwright) on `vite preview` (port 8790), each on
                                   # a new database filled with the demo (fixtures.ts opens ?demo-days=150 first;
                                   # welcome and first-days start empty); Edge on Windows, Chromium elsewhere;
                                   # screenshots in test-results/screenshots/; and those of DEV_SPECS
                                   # (playwright.config.ts) on the Vite dev server (port 8792), where StrictMode runs
                                   # each effect twice
npm run perf                       # speed on 5 years of made-up days (port 8791): a table and test-results/perf.json

cd desktop; npm ci                 # once: the pinned Tauri CLI
npm run dev                        # the app from source as "Life Stats (dev)", on the page's dev server and its
                                   # own database in %APPDATA%\LifeStats-dev (the welcome screen the first time);
                                   # `npm run dev -- -- -- --data <folder>` puts the database elsewhere
cd src-tauri; cargo test           # Rust: the storage commands, where the data goes, the navigation limits

git config core.hooksPath .githooks   # once per clone: turns on the personal-data check
```

The user's log lives in the **installed Windows app**, 0.2.0 (Start menu "Life Stats", data in `%APPDATA%\LifeStats`,
protected like `data/`). `data/` holds the log from before 0.1.0, kept untouched as an extra backup. Nothing in this
repository opens either: the page keeps its own database in the browser, and the app in `%APPDATA%\LifeStats-dev`
(ADR 0012); `--data` refuses `%APPDATA%\LifeStats` and any folder holding a `tracker.db`. Nothing built from this repository reaches the installed app before 0.7.0, and
nothing is installed on this PC. Do visual checks on the demo (`npm run dev`), never on the real log.

## Where things are

- **The Python server is gone** (step 4.4c, ADR 0014): the `v0-python` tag holds it, its tests and its data folder's
  format (`tracker.db`, `config.json`), and `docs/plans/server-checklist.md` says what each of its features became.
- **`desktop/`**: the Windows app, Tauri 2 (ADR 0004, 0009, 0012): it shows the built page (`web/dist`; the dev
  server under `npm run dev`). In `src-tauri/src/`: `main.rs` (the window, its size within the screen, its navigation limits, single instance, and
  the page's only two commands), `db.rs` (`db_query` and `db_batch` on one `rusqlite` connection: exclusive, WAL, a
  batch is one transaction, and no ATTACH, PRAGMA or extension) and `place.rs` (the data folder, `--data` and what
  it refuses). `capabilities/default.json` allows the two commands and nothing else.
  - Debug builds run as "Life Stats (dev)", `com.tiagodefreitas.lifestats.dev` (`tauri.dev.conf.json`), so they never
    meet the installed app; `main.rs` refuses a debug build without it. Every build, release too, uses
    `%APPDATA%\LifeStats-dev` until 0.7.0.
  - The installer: NSIS, per user, into `%LOCALAPPDATA%\Life Stats`. Uninstalling never deletes `%APPDATA%\LifeStats`;
    the identifier (`com.tiagodefreitas.lifestats`, provisional) must never be `LifeStats`.
  - The version: `tauri.conf.json`, `Cargo.toml` + `Cargo.lock`, `desktop/package.json` and `web/package.json` with
    their lockfiles, and `CHANGELOG.md` (`web/src/project.test.ts` keeps them equal, with the app's other config
    rules). `.github/workflows/release.yml` is paused until 0.7.0: it runs only when started by hand.
- **`web/`**: the page, a Vite project (ADR 0010) built into `web/dist/`; its tools pinned in `package.json` and the
  lockfile, each listed in ADR 0010. TypeScript is strict; Prettier formats every file. In `src/`:
  - `style.css`: every colour is a token, named by its role in `design.md` (`--main`, `--ideal`, `--card`, `--quiet`…);
    the mode and the palette (ADR 0020) are token sets picked by attributes on `<html>`, or on any element; every font size is `calc(Npx * var(--text-scale))`, `textPx()` in TypeScript.
  - `colors.ts`: the 8 colours a metric or a category can have, stored by name (`teal`), one shade per mode in
    `style.css` (`--color-<name>`; `--cat-1..5`, a category's colour by its place, are the first five). They draw
    icons, edges and chart lines, never text: `e2e/colors.spec.ts` checks 3:1 against `--page`, `--card`
    and `--control` in all 8 looks, and every text, goal sign and outline where it is used.
  - The frame: `main.tsx` (the only module that does anything when imported: it opens the database, puts the saved
    settings on the page with `settings/look.ts`, and draws `App`), `App.tsx` (header, bar, the address,
    loading, Ctrl+S, leaving with unsaved work), `shell/` (`views.ts`: the four sections of the bar, and in `hash.ts` where the
    old addresses of Records, of Missing data and of Settings' parts lead; `Header.tsx`, the name, the bar and, on a laptop, what the open section says beside it; `Tabs.tsx`, the bar, at the top, or
    at the bottom up to 640 px wide: `--bar-top` and `--bar-bottom` are the room it takes, which whatever sticks or stands
    at an edge keeps clear of; and the message bar, `NoticeBar.tsx`
    on `notice.ts`: one message after an action done at once, with Undo; `Welcome.tsx`, in place of the tabs while
    the store's `origin()` is 'new': the templates by group, the demo, the import, then the language, the palette and the
    mode, each with its preview (`SettingRow.tsx`), through `settings/choose.ts`, which Settings uses too; `DemoLine.tsx`, above every tab while it is 'demo', with "Start my own"; `OtherVersion.tsx`, in place of the page when the database is the user's
    and of another schema version, older or newer: nothing is changed, a copy of every row (`copyOfOther`), the demo in memory
    (`repository/memoryDemo.ts`), or a new start after two yeses),
    `nav.ts` (tab switching for views, and `stepBack`, the page's own Back, during which the address isn't written), and `motion.ts`, everything that moves from code, on the browser's own animations and
    never a View Transition, which takes the presses: `comeIn` (a section, a day), `useSlide` (a screen of Settings, a step, a
    sheet's second page) and `drawMoving`, which draws a change and moves what is marked `data-moves` (a name of its own on
    the page: rows, their cards and what stands under them) from where it was; the store draws the definitions and the events
    through it. A page works from its first frame, a new change takes over, and with "reduce motion" it is only drawn
    (`e2e/motion.spec.ts`). `press.ts` keeps each press with the button it began on, though that one moves away under the
    pointer.
  - The data: `repository/` is the only way to it (ADR 0002), and nothing calls `fetch`: the `Repository` interface
    (`types.ts`: `getDefinitions`, every live metric, active or archived, with every version, goal, level and pause it
    ever had, and apart the deleted ones (`deleted`) and the deleted categories with the metrics that went with them
    (`deletedCategories`); `getLog`, the logged days as stored, deleted metrics' values
    included; `getSameDayLogs`, the days on which something was logged that same day (`logged_days`, ADR 0021: what the
    logging streak counts), kept by `planSameDay` in `save.ts` within each save, for the user's today only;
    `deleteDay`, the values of the metrics the Log shows; `saveValues(day, answers)`, only the metrics named, under the version
    in force that day, and a +1 metric's lower total that is what is left without its newest taps takes those back, the others
    keeping their times; `tap`, a +1 metric's one row per tap; `clearValue` and `undoClear`, all that a day holds for a
    metric taken back, and exactly those rows put back; settings, events (`deleteEvent` marks the row and `restoreEvent` takes the mark back) and skips (`skip`, any metric in use that day;
    `skipDays` and `unskipDay`, the whole day as one mark, `Skip.metric` null, step 5.11b); `createMetric`, `editMetric(id, draft, choices)` (a goal from
    the edit's day or since the start, `goalFrom`; a `newCategory` in the draft is made in the same transaction),
    `moveMetric` (with a `toCategory`, step 5.9d: into another category at the drop's place, a History entry,
    `planDrop`), `setArchived`, `deleteSummary` (what a delete takes, counted: metrics, values, taps, days, lists,
    chains, and whether anything was logged), `deleteMetric(id, typedName?)` and `deleteCategory(id, typedName?)`
    (ADR 0019, 0025: the name typed as shown is required when anything was logged, compared by `isNameTyped`, which the page uses too; each writes the erase requests in the
    same transaction; a category takes its live metrics, each marked `deleted_with`), `restoreMetric` (alone from a
    deleted category it comes back in "Other"), `restoreCategory` (with exactly the metrics deleted with it; each
    restore cancels its erase), `setCategoryArchived` (its active metrics with it, `archived_with`; unarchived, exactly
    those; a metric unarchived alone wakes its category), all planned as rows in `lifecycle.ts`, each metric's with a
    History entry, "Other" never archived or deleted; `pause(scope, from, to)`, `resume(scope)` and
    `undoPause(result)` (step 5.11a: a metric, a category's active metrics or every active one; a metric already
    paused then, or not paused today, is left as it is; a History entry each, kind 'pause' or 'resume', planned as
    rows in `pauses.ts`; `RowSet` holds `metric_pauses` too, and `metric_chains`: a metric's cue, step 5.12,
    `MetricDraft.after`, one row per metric written by the edit planner, never itself and never a circle,
    `chains.ts`, its ends deleted or archived leaving it hidden, `MetricDef.chains` and `cueOf`); `eraseDue` (after 7 days, every row naming the metric or the
    category goes but the events, which lose the link, and the request, marked done; the tables from the model's
    links, `erase.ts`; run by `openLocal` as the database opens), `createCategory`, `editCategory` and
    `moveCategory`, planned as rows in `categories.ts` (not history), `createList`, `editList` (the name and every
    metric in it, in its order, sent whole), `moveList` and `setListDeleted` (the Undo restores it; a deleted
    metric keeps its place, which comes back with it and goes with its erase), planned as rows in `lists.ts`, none
    touching a metric, `Definitions.lists`; the device setting `logList`, 'all' or a live list, checked by the
    repository (`rules.ts`), `getHistory` and `undoChange`: the editor sends
    the whole metric as it should be, a `MetricDraft`, and each change is one transaction and one `metric_changes`
    row, ADR 0016; `getEditContext`, what the editor needs to run
    the same planner before saving), `LocalRepository` (`local.ts`: the data model's rows on a `db/`
    driver, each save one transaction, and nothing removed for good but by `eraseDue`; `start.ts` makes an empty
    database 'new' (the welcome screen), fills the demo only when the address asks (`demoIn`: `?demo-days=150`, and
    `&demo-metrics=200` for the speed tests), rebuilds an older schema's demo or new one and refuses an older
    schema's database of the user's; a demo, and never another origin, is filled again, keeping the look and the language,
    once the address asks for another number of days or metrics, `isAnotherDemo`; below the Repository, on the driver, `startDemo` (only on 'new') and `startOwn`
    (only on the demo: an empty 'new' one, a new profile), each one transaction keeping the look and the language;
    `getOrigin()`, and the first metric or event marks a 'new' database 'user' in the same transaction), `MemoryRepository` (the
    fake for tests, on the same rows), what both share (`definitions.ts` reads the rows, `save.ts` plans a save as rows
    to write, `edit.ts` and `undo.ts` plan a metric's create, edit and undo the same way: presentation in place, the
    rest from a day, reaching later versions field by field except what each owns (`versions.ts`), goals kept on
    each range (`goals.ts`), the history entry from a working copy of the rows (`rowset.ts`, `history.ts`); a
    template's name, description or level changed to words of the user's own stops following it, whatever the
    draft's flags say (`ownWords`); `rules.ts` checks what comes in, with the messages, and gives the plans' today
    from the day-start hour (4:00, `DAY_START` in `model/day.ts`, unless `dayStartsAtHour` is stored), as the page's
    `today()` does, `userToday`) and `contract.test.ts`, `editing.test.ts` and
    `combinations.test.ts` (what both pass, on `testing/repositories.ts`; the last, step 5.14, the steps together
    and 120 of them in a seeded random order). In a browser the database is SQLite WASM on OPFS in a worker
    (`db/browser.ts`, `db/worker.ts`), which holds a lock so a second tab is refused; in the app it is the native file
    (`db/native.ts`, through the two commands), picked in `main.tsx`.
    `data.ts` is the store, read by views through `useStore.ts`: the definitions (`DEFS` as the page shows them, a
    template's words in the page's language where a metric follows them, drawn again when the language changes; the
    editor starts from the rows as stored, `rawDefOf`), the log, and each metric's readings
    and goal judgements (`judgedOf`), worked out when first asked for and kept: a save, a skip or a metric created or
    changed (`putMetric`) drops only that metric, a new day or a moved start
    everything; readings are found by
    their day (`readingsIn`, `readingOn`), never by place alone. `everLogged(id)` and `loggedYet()`: whether a metric, or any, has something logged; `loggedAtAll(day)`: a value or a +1 of any metric
    (Clarification 10), the days the correlations keep and Stats and the days to fill in count; `sameDayLogs()`, the days the streak counts, kept as the repository keeps them; `isDaySkipped`,
    `isSkippedAlone`. Where the data starts is derived (the earliest first
    day or logged day), never a setting. Views list the metrics with `groupedDefs()` (by category, archived ones too:
    Stats, the Timeline; `catOf`, `colorOf` (its own colour, else its category's), `metricVars`,
    `shortName`; a metric whose category is null or unknown is in "Other"; `categoryLabel`, a category's name, or the
    page's word for "Other" when it has none, `own` saying whether the user wrote it; `categoryList()`, every live
    category in its order but the archived ones, `archivedCategories()`; `putCategories`, after a category changes, redraws without
    working anything out again; `listsOf()`, `shownList()`, the Log's list unless it was deleted, `setLogList` and
    `putLists`)
    or `activeGroups()` (the Log, the cards of Stats, which put the archived ones last; the days to fill in skip
    `isArchived`), and `marksEvents` says whose charts show timeline events.
    `backup/`: the export (the whole database as JSON, with the schema version, origin and profile; CSVs of the days
    and the timeline, formula-escaped) and the import (an empty database, or the demo replaced after a yes; a 'user'
    one refused; the whole file checked with `checkRows` first, then one transaction), on the driver that `main.tsx`
    hands over; Settings → Export and Settings → Import (`settings/YourData.tsx`) offer them.
    `demo/`: the demo's made-up days as the data model's rows, seeded (150 days, or five years for the records snapshot
    and the speed tests): 23 metrics that between them show every kind of goal, of "which days" and of a day with
    nothing logged, and only what was logged is stored (no defaults); halfway, Energy's range goes from 0–5 to 0–10
    and Water's goal goes up; Water is on a bar, and a few days were filled in later (no `logged_days` row).
  - Calculations with no DOM: `stats.ts` (a metric as Stats shows it, `Shown`: as measured at the range's end, its
    ratings on today's range; its counted values per day, `dayValues`, read once per range; `statOf`; how its goal
    did, `goalSummary`: a month or longer by its total, a week by its own periods, ADR 0022; the chart's goal and ideal lines and the days
    its measurement changed), `util.ts` (dates and numbers), and `metrics/` (ADR 0015; every view reads through
    it): a metric's definition and what is in force on a day (`defs.ts`), the one check of a definition
    (`validate.ts`: the spec's "Checks before saving", each problem naming its field and row, with a `code` that is
    the key of its words on the page, `issue.*`; the import, `checkModel` and the editor use it), what a day with nothing logged
    is, as one question over `required` and `when_blank` (`blank.ts`, ADR 0023), how far a level stands from the first one
    (`levels.ts`: one rule, to the power of 1.3, for the Log's tiles, its small drawings and Stats, and whether the first level means
    "nothing"), how a rating or a typed amount is answered on the Log (`control.ts`, `controlOf`: its maker's choice, `log_control`, or
    the automatic one: buttons up to 7 values, a bar up to 41, else a number; presentation, never a new version), what it
    says on each day, logged or not, never throwing (`reading.ts`: what can't be
    read is logged, marked `unreadable` and never counted; `paused` on a day a pause covers, logged or not: a value
    logged then counts in averages and toward its period, while a daily goal, a streak, "every N days" and the records'
    runs leave the day out, and a "none at all" slip on it still counts), ratings by percentage (`scale.ts`), goals judged by day
    or period and counted only in the unit of the goal at a range's end since it last changed (`goals.ts`,
    `inGoalUnit`), a month or longer judged by its total, and two picked dates by the share of the goal of that many days (ADR 0024), for
    Stats alone (`total.ts`, `totalOver`, its own numbers in `TOTAL`), streaks (`streaks.ts`), the "none at all" slips (`slips.ts`) and the goal ring (`ring.ts`, `ringOf`:
    the fill, the second ring, the state against an even pace and the numbers its words need, for any goal on any day; a
    hint that reads the judgements and that no streak, record or result reads; its own numbers in `RING`); its tests
    build definitions with `testing/metric.ts`, every goal the model accepts with
    `testing/goals.ts` (rows made there and kept by the validator, never from the creator's form), and `testing/extremes.ts` is a profile at the limits of what the app allows (the longest names,
    the largest numbers, 10 levels); the parts page draws a row for each of its metrics. `lastDays.ts`: the last seven days of a metric without a goal, for its small drawing, as high as they stand among the last 90.
  - One folder per view, its rules (no DOM) next to its components: `log/` (`LogView.tsx`, from the top: the day, its arrows,
    the calendar and its menu, `DayHead.tsx`; the days to fill in, from `missing/`; on today's Log the logging streak,
    `streak.ts` and `StreakCard.tsx`, with, on a laptop, how many goals are in each state; the lists' chips; a card per category, `Category.tsx`: its name, or the "⋯" on its line, opens
    its menu, its count is of the metrics that wait for an answer (`folds.ts`: required, or blank without one), and it
    folds to one line by hand, or by itself on today's Log once nothing in it is left to answer, no row of it is open and
    everything is saved, nothing stored; two columns from 1000 px wide, `components/useWide.ts` (and `usePhone`, up to 640 px); with one or two metrics,
    `first.ts`, one column, nothing folding by itself, and what the Log says with no row to show or under the first yes or no; and how the save went,
    `SaveStatus.tsx`, in the top bar on a laptop and at the foot on a phone, a failed one a message that stays in view,
    with Retry; a row per metric drawn with the version
    in force on the open day, `MetricRow.tsx`, fed by props so the creator's preview draws the same row: its ring or
    small drawing, its name, which opens its menu (so does a "⋯" for the mouse, and only that on an open row), how its goal is going in words, `line.ts`, read from the store (`keptLine`, kept until
    that metric changes) or from a log of its own, and how it is answered, `answers.tsx`: a tick, two words, the "+1" pill, whose total opens the row, or a button that opens the
    row, one at a time, on its buttons, its bar or its number, with the quick values of `quick.ts`; an open row is a panel with large controls, `RowPanel`: a large number over its bar, a
    box between − and +, a button per value, or a tile per level and for each of two words (`parts/Tile.tsx`), whose check never celebrates a slip
    (`wordSigns` in `model.ts`), with the goal marked on the bar and under it, or as a slim bar (`goalBar.ts`, from the ring), and
    "Clear" and "Done" at its foot. Saving with Done (design.md): one press on a tick, a word, a level, a value's button or "+1" is
    written at once; what is moved, typed or picked in an open row only shows, until Done or Enter; closing it any other way (a press
    outside, `pressOutside.ts`, Esc, its own button, another row, day or section) stores nothing, and a message brings it back with
    "Recover" (`messages.ts`, which also has the Undo of Clear). Opening keeps the row's top where it was (`KeepTop.tsx`); a row that
    stores nothing, in the creator and on the parts page, is `useTrial.ts`'s; pressing the ring or the drawing opens the metric in Stats on the days around the open one, `toStats.ts`
    and `rangeAround`, and is the one change of view that adds a step to the browser's
    history: Back, in `App.tsx`, returns to the day and the place kept in that entry, `shell/logPlace.ts`; in each
    category the important ones first (priority 'high', screen 4's "Important"; `importantFirst` in `metrics/defs.ts`),
    marked "Important" with a pin (`components/ImportantMark.tsx`), each part in the user's order; a default shows
    quiet, and is stored only when kept or changed; a rating or an amount is
    drawn as `controlOf` says, a button per value, the bar, whose number shows its step's decimals (`readout`), or a
    number box; what a metric's menu and a category's offer is decided in one place, `editor/choices.ts`, wherever they open: Edit, History, See in Stats,
    Skip (or Ask again), Pause… (or Resume), Archive and Delete; and New metric here (which wins over a template's group), name and colour
    (`editor/CategorySheet.tsx`), order, Pause, Archive and Delete (in Settings the same menus have no day to skip, and Move up and Move down; History, Archive and Delete are also at the
    end of the card that edits); Skip, while nothing is logged that day, and "Skip this day" at the Log's foot ("Skip the
    whole day" with a list open), each at once with Undo (`skipping.ts`), and a skipped row says so, with Ask again
    for its own skip; once a row is answered (a Yes, or any value), "Next: Journal" for each metric that comes after
    it and is still to answer (not skipped, paused or archived), which opens its row and takes the focus to its control, a list that
    hides it giving way to "All" (`next.ts`); a paused row is greyed, says "Paused until …" and has Resume while the pause covers today, and each
    category's menu and the Log's foot have Pause… or Resume (`editor/PauseButtons.tsx`, "Pause everything…" in
    Settings too), through `editor/pause.ts` (how long, `PAUSE_LENGTHS`, both days inside it, and the day it comes back) and its sheet, `editor/PauseDialog.tsx`, said with Undo; Archive
    done at once with Undo in the message, `editor/lifecycle.ts`, and Delete through `editor/DeleteDialog.tsx`: the one
    question of ADR 0025 (what goes, "Archive instead", the export and the name typed), or at once with Undo when
    nothing was ever logged; the lists' chips, "All" then each list, once there is one (`lists.ts`: a list shows its
    metrics in its order within each category, the counts still count every metric that waits, a line says how many it hides
    still to answer, and "Delete the whole day" says how many values are not on screen; the choice is `logList`);
    `session.ts` holds the open row and what it shows, and apart the writes, on one queue, in the order they were made and one at a
    time: answers, taps, clears), `editor/` (what `EditorHost.tsx`
    draws, one thing at a time: the creator, the card that edits and History, and the questions; a new metric is made in `Creator.tsx`, one `<dialog>` of one size from step to step, with four screens over one form, `form.ts`: its defaults
    per answer, a metric's draft as a form and back, keeping what the form doesn't
    show (a template's or the metric's own answer, `answerFrom`, while the answer keeps its kind), the draft it sends,
    and the editor's own rule that an amount's step fits its decimals (`stepProblems`), its numbers read in `numbers.ts`; its goal is `goalForm.ts`: a card
    (get to, stay under, stay between, none), a way of counting (each day, total, average, days) and a sentence, which are the model's seven kinds both
    ways; each box keeps what was typed for each thing it can mean (`Memory`); a goal no card can say, only from a file, stays as it came (`unsaid`); `goalForm.test.ts`
    makes again every goal session 3a's creator could make (`testing/goals-session-3a.json`), and `GoalScreen.test.tsx` each shape of them by pressing;
    under it, "How it will look on your Log", `goalLook.ts`: the Log's own ring and line (`rowLine`, `RowDrawing`) on a made-up day, never the user's; "What if you log nothing one day?" is one
    group of choices, `BlankDayCard.tsx`, whose start follows the answer and the goal until the user picks one,
    `blankPicked`, its words in `blankWords.ts`; `preview.ts` runs the repository's own planner on the draft, so each issue shows at its
    field, and gives the preview's Stats line; screen 4, `SaveScreen.tsx`, is a card for each thing, its row on the made-up day (`onMadeUpDay`) for a new
    metric with a goal, and what most never need behind "Colour, first day and more" (`MoreFields.tsx`, in `Fold.tsx`, which opens by itself on a mistake); editing is `EditCard.tsx`, on the same form and screens: six lines (`card.ts`, no DOM), each with
    what the metric is now, or before and after in History's words, and each opening that part alone, with one save at the end that counts the lines changed (what both forms
    share, closing, the question and the save, is `useMetricForm.ts`, and `made.ts`, a form through the planner); its last card, `BeforeSaving.tsx`, asks from when the edit applies, and
    `effects.ts` says what it changes, with counts from the log, each sentence under its field and again there, and `goalPreview.ts` judges the past again with a goal set since the start or levels ranked again
    (the streaks, the periods met and the records that change, through `metricRows`' own source of days);
    `History.tsx` lists a metric's changes in a sheet, each with its icon, a title that says what changed and its date, and each field before and after in words (`entries.ts`, drawn by `Words.tsx`, the
    user's own text marked), and Undo first says, on a second page of the same sheet, what it will do, from `planUndo` and the same sentences, or why it
    can't; `say.ts` puts numbers and days in an issue's or an effect's words; `open.ts` opens them, from "+ New
    metric" and each row's menu on the Log and from Settings → Metrics and categories, `settings/Metrics.tsx`, a card per category with the rows
    of `settings/Row.tsx` and a search, which also moves a
    metric up or down in its category (`settings/moves.ts`: one move at a time, each reading the order as it is
    then) or by dragging its handle, by mouse or touch, within it or into another, and a category the same way
    (`settings/DragHandle.tsx`, on `components/useDragOrder.ts`), makes, renames, recolours and moves categories, "Other" too, archives one with its metrics and deletes one
    through the same questions (`editor/CategorySheet.tsx`, which with a list's sheet shares `editor/useFormSheet.ts`, `settings/categories.ts`; screen 4's "New category…"
    makes one with the metric); beside it, each a screen of Settings, the archived categories and metrics (`settings/Archived.tsx`: Use again, History, Delete), the deleted ones,
    each with the day it is erased for good and Restore, a deleted category with its metrics under it, each with its
    own Restore (`settings/DeletedMetrics.tsx`), the paused ones (`settings/Paused.tsx`) and the lists, made, renamed, filled and ordered in a sheet (`settings/ListSheet.tsx`), moved or dragged,
    and deleted at once with Undo (`settings/ListsSetting.tsx`, `settings/lists.ts`); a move or a save puts the focus on the row's "⋯" (`settings/focusRow.ts`); screen 1 is
    one field that searches the templates and names the metric, `NameScreen.tsx`: cards pressed whole, what is already the
    user's first (opened, or brought back), then the templates by group: one fills the form,
    `formOfTemplate`, and opens screen 4; screen 2 has the four answers' cards, `AnswerScreen.tsx`, the chosen one's details in one card,
    `AnswerDetails.tsx`, whose “Limits and step” is a `Fold.tsx` too, and the Log's own row to try, `TryRow.tsx`, which screen 4 has too; the form follows a template's words while each box reads as them in the
    page's language, `followsTemplate`), `stats/` (`StatsView.tsx` keeps all under the main chart while only its metric or grouping changes, `Basis`;
    step R.5b: `RangeBar.tsx`, the ranges, their arrows and "Group by"; `DatesWindow.tsx`, two dates on one calendar, in boxes or from an event, on `twoDates.ts`, where nothing swaps and nothing changes until "See N days"; `range.ts`: the days of a
    week, a month, 3 or 6 months, a year from January to December (`isYear`: all time too, while it lies in one; an old address with 12 months opens it, `yearOfTwelve`), all time or two dates, never before the data starts or after today, which arrows follow the
    calendar, and the period a range is compared with; `place.ts`, what Stats is on, kept in the address, where a
    deleted metric leaves the charted place, `forgetChartMetric`, and `openMonthOf`, a day's month from the Timeline; `MainChart.tsx`, one or two metrics picked from a list with their icons, its headline, `headline.ts`, its notes, the picture and its table; and,
    with no DOM, `series.ts`: each day's, week's or month's value, the line and the goal in force, for one metric or two; `amounts.ts`, what adds up: a capsule for each day,
    week or month, or a column of levels, `columns.ts` (as high as its days, a part per level, the first one out where it means "nothing"), and for a month, a year
    or two picked dates "So far", the total growing, with the goal's line only where it can't say something else than the app (what is
    asked is `metrics/total.ts`'s), its words in `amountWords.ts`, when the goal was met only beside "So far"; `apart.ts`, the decimals that tell a number from the goal it doesn't meet, for every place that writes one; `calendar.ts`, the calendar by day of a yes or no, in dots, of levels, in glasses, and of "none at all", in empty rings and
    amber slips, with each week's or month's total, twelve small months for a year; `draw.ts`, a series as what the line draws, and the words of its axes and
    key; `read.ts`, what one place says when it is pointed at, tapped or walked to, and in the table; the cards, `StatCards.tsx`,
    one per metric in use by category, then the days fully logged, then the archived ones: the headline's own numbers, `GoalHow.tsx`, the ring, `cardRing.ts`, which is closed
    exactly when the goal was met, and the small drawing, `cards.ts`: a line, the capsules of an amount, the columns of levels from 6 months on, or dots, `dots.ts`, twelve circles for a year
    (`charts/YearCard.tsx`, in six columns or four, whichever makes them larger), all in the room the card has, which they never make taller (`charts/useRoom.ts`);
    each mark as strong as `tones.ts` says, one hue with a step at the goal; `label.ts`, what the label says under the mouse; `TurnCard.tsx` turns one to its records, `CardRecords.tsx`, drawn only then, and never makes the card taller;
    a card out of view isn't laid out (`content-visibility`), so its height is a guess until it is seen, and `scrollToView` in `util.ts` goes the rest of a jump once the page stops;
    `MonthsPanel.tsx`, Months at a glance, one calendar year whatever the range, on `months.ts`: how the goal went, in the card's own state and number ("6 of 13" on set weekdays, "2 times" for every N days), or without
    a goal water as high as its days, a month dashed when days are missing, each row worked out as it comes near (`components/useNear.ts`); `Patterns.tsx`, the last two parts, which keep
    a range of their own, All at first, and are worked out after the rest shows: `WeekdaysPanel.tsx`, By weekday, on `weekdays.ts` (what counts as "it", one rule per metric; "a clear habit" from 3.5 standard
    errors, "probably" from 2.6), and the correlations; `MetricPick.tsx`, the list of metrics with their icons they all use;
    a part with too few days is one line that says what it needs, `NeedsMore.tsx`; the "i" of the main chart, the months, the weekdays and the
    correlations, `InfoButton.tsx`: how to read what is drawn there now, a panel, on a phone the sheet, never the user's days; `explain.ts` says which
    sentences are true of the drawing, the same as in `docs/specs/design/session-3/explanations.md`, and `correlations/explain.ts` those of a pair; `ExplainExample.tsx` draws the made-up
    examples), `correlations/` (inside Stats, How your metrics move together:
    the numbers in `maths.ts`, the links' short sentences in `words.ts`, which pairs in `pairs.ts`, each metric's column read once
    per range, days with nothing logged at all left out; the list, of all metrics or of one, `Findings.tsx`; `selection.ts`, the pair, the lag and whose links; the chosen pair, `PairDetail.tsx`: its days in
    groups, `groups.ts`, said in `pairWords.ts` and drawn three ways, `PairViews.tsx`; the grid of all pairs, `Matrix.tsx`, drawn once it is opened), `records/` (no view of its own: a series' numbers in
    `calc.ts`; in `rows.ts` each metric's rows from its readings and judgements, in words, which of them a small card shows, `backRows`, what a first one needs, and the days fully logged), `timeline/` (`TimelineView.tsx`, the events by month, the search behind its button
    and one row of tags; `EventForm.tsx`, the only form, new or edit: a panel beside the events from 1000 px wide, else a sheet, kept while another section is open, and what is typed in it is known to
    `unsaved.ts`; `EventCard.tsx`, whose "⋯" has all that can be done; `tags.tsx`: the built-in tags, `model/tags.ts`, are always offered, and a log holds a row for each once an event uses it; `change.ts`, a delete at once with Undo; `MonthNumbers.tsx`, three metrics that open into all of them, on `month.ts`: Stats' own
    range and change, a month still running against the same days of the month before), `missing/` (the days to fill in, `DaysToFill.tsx`: one
    line on the Log that opens on them, also from the day's menu, Stats' line and the old address of Missing data,
    `panel.ts`; `days.ts`: a required version's unanswered days, from the
    readings, the important ones first in each day; the days with nothing logged at all, in runs, `nothingLoggedRuns`,
    which "Nothing to add" skips whole, both in `toFill`, which the dots of the Log's calendar read too, for the month on screen; `nothingLoggedIn`, Stats' line under the main chart, on its days within the same span), `settings/` (`SettingsView.tsx`: a short first page, `SettingLine.tsx` for how the app looks and reads, then a line for each screen, which says what it holds, `held.ts`;
    `screens.ts`: the open screen, in the address (`#settings&screen=metrics`), a step in the browser's history when a line opens it, and left as it was when the section changes; on a phone Archived and Deleted are one). Shared: `charts/` (our own SVG, no chart library: `LineChart.tsx` on
    `linePlan.ts` and `scale.ts`, `AmountChart.tsx` on `amountPlan.ts`, `PairChart.tsx` on `pairPlan.ts`, `DayCalendar.tsx`, and `Reading.tsx`, how those four are read, one place at a time by mouse, finger or
    arrow keys, a slider for a screen reader; the cards' `Sparkline.tsx`, `AmountCard.tsx` and `DotCard.tsx`, read by the mouse alone, `CardLabel.tsx`; `capsulePlan.ts`, the capsules of cards and chart, `columnPlan.ts`, the columns of levels of both, `Water.tsx`, a month without a goal, `labelPlace.ts`, a label beside its mark, never over it or
    outside, `wave.ts`, the water of a month, and `useSize.ts`, the real room of a chart) and `components/` (`CardBoundary.tsx`
    goes around each Log row, card of Stats and its records, chart, the correlations and each Timeline month: one that throws
    says so in its place, and tries again once the data changes; `ArchivedMark.tsx` beside an archived metric's
    name; `Named.tsx`, a sentence with the user's names marked in it; `ColorChoice.tsx`, the named colour swatches of a metric and of a category; `Steady.tsx`, a number that
    changes while the user presses or drags (the bar's, the +1's total, "x / y done") in a box as
    wide as the widest text it can show, drawn unseen in its place, so nothing beside it moves; `glass.ts`, a circle filled from its floor; `dragOrder.ts`, where a dragged
    row lands and how fast the page scrolls at an edge, with no DOM, run by `useDragOrder.ts` on Pointer Events with
    no library: a handle in `touch-action: none`, a drag only past 6 px, the row under the pointer until it is dropped and drawn
    in its place, Esc puts it back; `useModal.ts`, how every
    `<dialog>` opens and closes: the focus back on what opened it, which a row's menu makes its own button; after a save,
    `log/showCard.ts` waits for the row to be drawn and focuses its control). `templates/` (step
    5.13a, no DOM): the 16 templates in four groups, `templates.ts` (each one's answer, icon and which way is good;
    their words in the locales, `templates.<key>.*`, `templates.group.*`), `names.ts` (their words in either
    language read from the locales themselves, so the repository accepts a delete's typed name in both, `namesOf`;
    `asShown`, a metric with its template's words where it follows them) and `choose.ts` (the search in both
    languages, accents aside; the user's metric from a template; a group's category: by its key, else named as the
    group in either language, else a new one with the key and no name, made with the metric). `icons/`: the interface's icons, `interface.ts` on the files in `icons/interface/`, drawn by
    `UiIcon.tsx` in the text's colour, one meaning each (design.md, "Icons") and never a typed symbol, which
    `interface.test.ts` checks (a goal's sign and word together: `components/StatusMark.tsx`; a save's check:
    `components/StatusLine.tsx`); and, apart, a metric's icon (ADR 0017): Lucide's SVG files copied unchanged into `icons/lucide/` with its
    `LICENSE` (also in `web/public/third-party-notices.txt`, which ships in `web/dist`; `icons.test.ts` checks both),
    `icons.ts` (the offered list in screen 4's order, each file read once, the search in both languages) and
    `Icon.tsx` (drawn inline in `currentColor`, hidden from screen readers beside the name; a name it doesn't offer
    draws nothing); screen 4's field is `editor/IconField.tsx`: eight in view (`likelyIcons`), and the arrow opens all of them with the search. `model/`: the data model, schema version 4 (ADR
    0013, 0015, 0018, 0021: "Other" is a row, key 'other', with a derived id, one live per profile; a metric in it keeps
    `category_id` null; every new database gets it), with `checkModel` (`check.ts`) for every rule SQL doesn't enforce, each metric's definition through
    `metrics/validate.ts`; `db/`: the SQL driver interface every storage sits behind (ADR 0012).
  - `parts/` (step R.3b): one version of each part a screen is made of (`Button.tsx`, `Field.tsx`, `choices.tsx`: tick,
    switch, chips, choice, which may have nothing chosen, `TickLine`, a tick with its words, and `Options`, a group of choices with a line
    under each; `OpenRow.tsx`, a line that opens something, with what it holds now, several in one card; `Select.tsx`, every list to choose one from, a real `<select>` with the app's look where the browser can; `Bar.tsx`, `Tile.tsx`, `surfaces.tsx`: card, message, an empty screen's icon, line and button, chart frame; `Calendar.tsx`, the only calendar, on `month.ts` (its weeks, its keys, what can be chosen, where it opens), which `Popup.tsx` opens beside its button, or as a sheet on a phone, and `DateField.tsx`, a date typed or picked, on `readDate.ts`: it holds a day or what was typed and isn't one, so a form asks `isDay` before saving; `Menu.tsx`, whose title says whose it is, opened by a name or by a "⋯" (`useMenu`), in the page only while it is open, so a closed one takes no press, and always seen whole: under its row, over it or beside it on a laptop (`menuPlace.ts`, no DOM; the words of what it is for are marked `data-about`, and in them the name, `data-name`), a sheet on a phone; `Sheet.tsx`, with a quiet line under its title and, on a second page, the way back, which Esc and the browser's Back take too; `ask.ts` and `QuestionSheet.tsx`, the app's own yes-or-no question, never `window.confirm`, on `over.ts`, what is open over the page: Back is its Esc, and behind a question nothing changes the day, the view or the row (`isAsking`, `onceAnswered`); and
    `RowButton.tsx`, the button at the end of a Log row, whose words come from how the metric is answered; and in
    `components/`, `Ring.tsx`: the goal ring, its sign and word, and the small drawings, all in one 44 px place, on the
    arcs of `ringArcs.ts`, whose length moves under `data-live`, `useLive`), with their styles in `parts.css`, loaded after `style.css`. Every screen uses them. `web/parts.html` (`parts/page/`, under `npm run dev`
    at `/parts.html`, `?palette=ink-mint&mode=dark` for one look) shows every part in every state and look, in English
    only; a new part or state goes there too, and `e2e/parts.spec.ts` reads its contrast and size from it. The built app
    doesn't have the page.
  - Words: `i18n.ts` (`t()`, `locale()`, `useLanguage()`) and `locales/en.json`, `es.json`. Every word the page shows,
    `aria-label`, `title` and `placeholder` included, goes through `t()`, plurals with `count`. Names the user wrote
    are never translated and carry `data-user-text`; a default event tag and the "Other" category or a template's group with no
    name of the user's are translated by key, and carry no `data-user-text`. A metric's name, description and levels that
    follow its template show in the page's language too (`templates/names.ts`), drawn like any metric's name. The repository's messages (`repository/rules.ts`) are in English only.
- **Adding a setting value**: `web/src/settings/options.ts`, its words in both `locales/*.json`
  (`settings.<key>.<value>`), and for a palette its block in `style.css` and the short name a phone shows (`settings.palette.<value>Short`); a new setting also needs its scope
  in `web/src/model/settings.ts`.
- **`tools/`**: `draw-icon.ps1` (the `.ico` from `web/public/icon.svg`). A one-off script for the user's own data goes
  here too, run with Node (ADR 0014): dry run first, backup before writing.
- **Tests**: the page's next to their modules
  (`*.test.ts`, Vitest; `*.test.tsx` components start with `// @vitest-environment jsdom`), their shared set-up in
  `web/src/testing/` (the tests' metrics in the model's own form, `definitions.ts`, with ids derived from their
  keys, categories' too; `seedStore()`, `logged()`, `defOf()`, a Log row opened and read with `rows.ts`, a choice of a "⋯" with `menus.ts`, a date typed or picked with `dates.ts`, the room of a card's drawing, `room.ts`, `localRepository()`, `fakeToday()`, and what is undone after each
  test; each file loads its own modules, `isolate: true` in `web/vite.config.ts`, as `project.test.ts` checks, and one
  that draws `<App>`, which starts the page once per module load, has one test); end to
  end in `web/e2e/` (Playwright on the demo, by role and visible text, every page on a day of the tests' own, `TEST_DAY`; `useSettings()`, `choose()`, `openScreen()`, a screen of Settings,
  and `openView()`, which waits until the view's panel is no longer `aria-busy`, in `fixtures.ts`, with `TABS`, the bar's sections, `pickDay()`, a day of the Log's calendar, `turnCard()`
  and `allRecords()`, a card of Stats turned or opened, and `finger()`, the browser's own touch; `sweep.spec.ts`:
  every tab and dialog in light and dark at 390 px and full width, nothing sideways, every control named, Tab
  never into something hidden; `everywhere.spec.ts`: the same in Spanish and in the 8 looks. Both go where `walk.ts` goes,
  so a new screen, menu or dialog is a stop there); Rust in `desktop/src-tauri/src/`. `web/src/fuzz.test.tsx` draws every view on
  random definitions the validator accepts (a fixed seed), with values that fit and values that don't: nothing may
  throw and no boundary may show. Most rules above have a test that checks them.
  Each suite's command and what it covers: `docs/dev-setup.md`.

## Where it's going

Phase 4 replaced the Python server with a local SQLite database on each device, on a data model built once for
every later phase (ADR 0012, 0013, 0014). From Phase 10, PowerSync syncs it with Supabase in the EU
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
- Code style follows what is there: small functions with a docstring or comment saying _why_; plain-language
  error messages a user can act on; no new dependencies without an ADR.
