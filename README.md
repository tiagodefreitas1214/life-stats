# Life Stats

> **Rebuild in progress (since 18 Dec 2026).** Life Stats is being rebuilt around a local database, a metric
> creator, year goals and more. Until the first usable version, `main` may not run as described below. The last
> usable version is [0.2.0](https://github.com/tiagodefreitas1214/life-stats/releases/tag/v0.2.0), and everything
> below describes it.

A private log of the numbers behind your days, with the statistics to make sense of them over months and
years. Each evening you log what you track (sleep, habits, study, mood, anything you define), and Life Stats
turns it into charts, records and streaks, with a timeline of what was going on in your life when the
numbers changed.

It runs on your own computer. Your log stays in one folder on your disk: no account, no cloud, no tracking.

![Stats: two metrics over three months, with goal lines and how they move together](docs/stats.png)

## What it does

- **Log** — one short entry per day, grouped by category: yes/no habits, counters, hours, and ratings on a
  slider. Changes save as you go, with this week's progress against your goal under each metric. A day with
  nothing logged shows what it would count as (a 0, a "Not done", the lowest level) as a dashed suggestion, stored
  only once you press it.
- **Stats** — any range, from this week to all time: every metric over time (and two side by side), a card
  per metric with its change against the previous period, months and weekdays at a glance, and
  **how your metrics move together**, with the honest caveats a correlation needs.
- **Records** — streaks, best calendar weeks (Monday to Sunday, or Sunday to Saturday) and months, highs and
  lows, all from the days you actually logged.
- **Timeline** — the events and circumstances that explain your numbers: a new job, a move, an illness, a
  trip. Tagged, searchable, and shown on the charts, so a dip makes sense years later.
- **Settings** — three styles (Field Notes on graph paper, Graphite on fine hatching, Daylight over faint contour
  lines), light or dark with a palette for each (Cream or Sand; Midnight, Espresso or Plum), nine accent colours, and
  cards or compact rows. Every palette and accent keeps text readable (WCAG AA contrast). Weeks that start on Monday
  or Sunday, the font of the text and its size (small, normal or large). English or Spanish (Español), or whichever
  of the two your system prefers.

| Log | Records | Timeline |
|---|---|---|
| ![Log](docs/log.png) | ![Records](docs/records.png) | ![Timeline](docs/timeline.png) |

| How your metrics move together | Settings |
|---|---|
| ![Correlations](docs/correlations.png) | ![Settings](docs/settings.png) |

## Install on Windows

Download `Life-Stats_<version>_x64-setup.exe` from the
[Releases](https://github.com/tiagodefreitas1214/life-stats/releases) page and run it. It installs Life Stats for
your Windows account only (no administrator prompt), with a Start menu entry and a desktop shortcut. Nothing else
is needed: no Python, no terminal. To pin it to the taskbar, right-click it in the Start menu → **Pin to taskbar**.

- **SmartScreen** may say "Windows protected your PC", because the installer isn't signed. Click **More info**,
  then **Run anyway**.
- **Your log** lives in `%APPDATA%\LifeStats`. Uninstalling never deletes it, and installing again picks it up.
  The uninstaller's "delete the application data" box only clears the app's own cache (folders named
  `com.tiagodefreitas.lifestats`), never your log.
- **Updating**: run the newer installer. Your log stays where it is.
- **Uninstalling**: Settings → Apps → Installed apps → Life Stats → Uninstall. Your log stays in
  `%APPDATA%\LifeStats`; delete that folder yourself only if you really want it gone.
- **Bringing in an existing log** (a `data` folder from running Life Stats with Python): **File → Import from a
  folder…**. It shows what it found and asks first, keeps a copy of what the app held
  (`%APPDATA%\LifeStats-before-import-…`), and never changes the folder you import from.
- **Moving to another computer**: install Life Stats there, copy `%APPDATA%\LifeStats` to a USB stick or a
  cloud folder, and import it with **File → Import from a folder…**.

## Try it

You need [Node.js](https://nodejs.org) 22 or newer and a current browser; the typefaces are included.

```
cd web
npm ci          # once: the page's pinned tools
npm run dev     # the page at http://localhost:5173
```

This opens the page as it is being rebuilt, with five months of made-up data (the demo) in a database inside your
browser. Click around: nothing you do there touches a real log. **Settings → Your data** exports everything as one
JSON file, plus the days and the timeline as CSV for a spreadsheet; none of them is encrypted. It also imports such a
JSON file in place of the demo, and never over a log of your own.

## Run it from source

On Windows, the app above is the way to use Life Stats. Version 0.2.0 also ran from source, on a small Python
server: its code and instructions are in the [v0.2.0 tag](https://github.com/tiagodefreitas1214/life-stats/tree/v0.2.0).
The rebuild removed that server ([ADR 0014](docs/adr/0014-retire-the-python-server.md)): the page now keeps its data
in its own database.

## Your data stays yours

Your log is one folder: `%APPDATA%\LifeStats` with the Windows app (paste that into the Explorer address bar to
open it), or `data/` when you run it from source. In it:

| What | Where, inside that folder |
|---|---|
| Every day you log and every timeline event | `tracker.db` (SQLite) |
| The metrics you track | `config.json` |
| Style, light or dark, palettes, accent, layout, week start, font, text size, language | `settings.json` |
| Daily backups of the database and the config (last 30 days you opened the app) | `backups/` |
| Backups taken before a one-time change to the data or the config | `backups/pre-*.db` and `config-before-*.json`, never deleted |
| Messages and errors of the server (when it runs without a window) | `tracker.log` |

An import keeps the whole folder as it was next to it, in `LifeStats-before-import-<time>` (never deleted).

- The server only listens on your own computer (127.0.0.1) and refuses requests made for other hosts.
- `data/` is in `.gitignore`: your log never ends up in a repository. As a second lock, a pre-commit check in
  `.githooks/` refuses any commit holding `data/`, a database, a backup, a log file or an export, even one
  added with `git add -f`.
- Each change is written to disk before the page says **✓ Saved**; a failed save says so and offers **Retry**.
- Stats has exports of everything as CSV or JSON. To move to another computer, copy the whole folder.

## Make it yours

> **Out of date until step 5.4.** The metrics now live in the app's own database (schema version 2,
> [ADR 0015](docs/adr/0015-goals-defaults-and-schema-version-2.md)), not in `config.json`; the metric creator of
> step 5.4 brings their editor, and this section will then describe it. What follows is the old config's format.

Everything you track is defined in `config.json` in your log's folder (`%APPDATA%\LifeStats\config.json` with the
Windows app, `data/config.json` from source). Edit it and reload the page (F5); no restart needed.

```json
{ "key": "water", "label": "Water", "short": "Water", "category": "body", "type": "number", "unit": "L",
  "step": 0.25, "min": 0, "max": 6, "stat": "avg", "goal": { "floor": 2, "target": 2.5 } }
```

- `categories` (top level) are the groups, in order: `{ "key": "body", "label": "Body & health" }`. A metric
  names its group with `category`; one without a known category shows under "Other".
- `type`: `bool` (yes/no), `number` (a box with − / +), `scale` (buttons from `min` to `max`, or a slider
  when `step` is below 1, such as `0.25`; the server then accepts only values on that step) or `level` (named
  levels, stored as 0, 1, 2…: `"levels": ["None", "Low", "Moderate", "High"]`, with an optional `levelHints` for
  each; give it `"stat": "count"` to count the days above the first level).
- A yes/no turned into a `level` keeps its history: at the next start each yes becomes level `fromYes` (default 1)
  and each no becomes 0, after a backup.
- `stat`: `sum`, `count` (yes-days), `countAtLeast` (days at or above `threshold`) or `avg`.
- `goal`: `{ "floor": 5, "target": 8 }` on the average, or with `"per": "week"` for a weekly goal (scaled to any
  range). `"lowerIsBetter": true` turns the target into a limit to stay under, such as screen time.
- `integer: true` accepts whole numbers only; `emptyValue: 0` records 0 when a saved day leaves it blank.
- `required: true` lists the metric under **Missing data** when it's blank (from `requiredFrom`, or the
  metric's own `since` date).
- A yes/no can have `plainCount: true` (just count the days), `yesLabel` / `noLabel`, and
  `countsAsDone: false` (left out of the "x / y done" count).
- `"timeFormat": "hm"` shows hours as hours and minutes and accepts `3:45`, `3h45` or `45m`.
- `"records": false` leaves a metric out of the Records tab.
- `eventTags` (top level) sets the timeline tags, and `eventMarkersOn` the categories whose charts show
  timeline events (default `["mood"]`).
- `dayStartsAtHour` (default 4): before that hour, it still counts as the previous day.
- Mood is rated from 0 to 10: 0 is the worst possible day, or "none at all" where higher is worse, such as
  stress and sadness. **Anger** has four levels (None, Low, Moderate, High) and **Sadness** is a 0–10
  slider that stays "not rated" until you move it.
- Removing a metric hides it but never deletes its old data. To rename a metric's `key`, add the old one as
  `"renamedFrom": ["oldkey"]` and restart: its values move to the new key once, after a backup. A page left
  open while the metrics changed can't save until it's reloaded, so it never blanks a metric it doesn't know.

## How the numbers work

- **Where the data starts** is worked out from the data: the earliest first day of any metric, or the earliest day
  logged. There is no start date to set. Each metric counts from its own first day.
- **What counts.** A metric's default (no, 0, its lowest level, or its own empty value) counts on a day you didn't
  log, once the day is over. A value kept from an earlier day is only shown, never counted. A day left blank,
  unanswered, skipped or paused is unknown and never counts as zero.
- **Ratings, types and units.** A rating whose range changed (0–5, then 0–10) is compared by percentage and shown
  on today's range. A new type, or a unit of another size, starts again: averages and totals are kept apart on
  each side; the chart plots the measurement in force at the end of the range, marks the day it changed, and offers
  a button that shows the days before.
- **Rates are fair across ranges.** Totals and yes/no habits are shown per week, over the days that count;
  ratings, sleep and screen time as averages, with the lowest and highest day.
- **Goals and ideals.** A goal has its own period (a day, a week, a month, a year, or every N days) and may have an
  ideal beyond it. Stats never scales a goal to the range's length: it says how many of the periods the range
  touches met it ("goal met in 3 of 4 weeks", "on 20 of 30 days", "4 of 5 times"), counting only periods already
  judged. **★** when the ideal was reached in at least half of them, **✓** when the goal was met in at least half,
  **!** when not; never colour alone. A range inside a period still running (this week) shows its progress so far
  against the whole goal ("1 of 3 days so far"), and says "missed" only once that is certain. "None at all" shows
  the slips and the days since the last one. When a goal's unit changes ("1 a day", then "20 a week"), only the
  periods since then count, in the new unit, and its streak starts again; a new target alone changes nothing.
- **Over time** charts by day, week or month, with a 7-day average (once 4 of 7 days count), weekends shaded,
  timeline events as small diamonds, and the goal and the ideal as dashed lines (a rate per day or per week) that
  step where the goal changed. Grouped by the goal's own period, each day, week or month is coloured and counted as
  the goal judged it, so "15 of 22 weeks at the goal or better" matches the card; one still running, or not judged,
  has no goal colour. A goal of days ("7.5 h on 5 days a week") has no line on the week and month charts, and their
  tooltip says "4 of 5 days at 7.5 h or more". Hover or use ← / → to read a day; **Show as table** lists it all.
- **How your metrics move together** measures the correlation (−1 to +1) of every pair with at least 7 days
  logged together, as is or with one day's delay (alcohol tonight, sleep tomorrow). Days with nothing logged at all
  are left out, so two +1 counters that both read 0 on days the app was never opened don't look linked; ratings
  count by percentage, and each metric as measured at the end of the range. Each link gets a strength and a
  confidence (**Fairly consistent** when its 95% range excludes zero over 14+ days, **Tentative** on fewer,
  otherwise **Could easily be chance**), a chart of the days, checks for a shared trend over the weeks and for
  weekends, and what it could and couldn't mean. A correlation is a pattern in your log, not a cause.
- **Records** count a metric's default (no, 0, its lowest level) on an optional day you didn't log, once the day
  is over; a day left blank, unanswered, skipped or paused is unknown and never counts as zero. A rating whose range
  changed is read by percentage on today's range, and only days measured the way they are today count (a new type
  or a unit of another size starts again). A goal's streak counts in its own period: days for "2 L a day", weeks
  for "3 days a week", months for "4 days a month", times for "every 14 days", each judged by the goal it had then,
  and only since the goal last changed its unit (a past year counts in that year's unit);
  "none at all" has its own streak, where a single slip now and then doesn't break it. Today, until it counts,
  doesn't end a streak. Weeks are calendar weeks, Monday to Sunday (or Sunday to Saturday, a setting), and months
  calendar months, so they compare like for like. A week's average needs 5 of its days, a month's 20. Of equal
  records the most recent is shown, with how often it was reached. "Best" and "worst" appear where the metric says
  which way is better; otherwise it's "highest" and "lowest".
- **Missing data** lists required values still blank, newest first. **Skip** leaves one blank on purpose
  (and **Skipped** can undo it); recent gaps also show as a quiet line on the Log.

## Development

- `web/` is the page, built by [Vite](https://vite.dev) into `web/dist/`
  ([ADR 0010](docs/adr/0010-frontend-toolchain.md)). It keeps its data in its own SQLite database
  ([ADR 0012](docs/adr/0012-where-the-database-lives.md)), in the data model of
  [ADR 0013](docs/adr/0013-data-model-version-1.md), schema version 2 since
  [ADR 0015](docs/adr/0015-goals-defaults-and-schema-version-2.md), through `src/repository/`. In it: `index.html`, `src/style.css` (every colour and font is a
  token; styles, light and dark, palettes and accents are token sets chosen by attributes on `<html>`), the
  modules in `src/`, with the calculations (`stats.ts`, `correlations/maths.ts`, `records/calc.ts`, typed) kept free
  of the DOM, and fonts, textures and icons in `public/`. A new setting value goes in `web/src/settings/options.ts`,
  and a palette or accent also needs its block in `style.css`; the tests check that they agree. Every word the page shows comes from `web/src/locales/en.json` and `es.json` through `t()` in
  `web/src/i18n.ts` ([i18next](https://www.i18next.com)); a test checks that both files have the same keys and that
  every key is used. The logo is `web/public/icon.svg`; `tools\draw-icon.ps1` draws `web/public/icon.ico` and the app's
  `icon.ico` from the same numbers.
- Working on the page, from `web/`:

  ```
  npm ci                # once: the pinned tools
  npm run dev           # the page from src/ with live reload, at http://localhost:5173, on its own database
                        # in the browser (filled with the demo the first time)
  npm run build         # web/dist/, the built page
  npm run check         # types, lint, formatting, unit tests and build, as CI runs them
  npm run e2e           # end-to-end tests on the built page (port 8790), each on a new database filled with
                        # the demo, in Edge on Windows; they also save screenshots of every tab in each style to
                        # test-results/screenshots/
  ```

- Tests, which run on throwaway data:

  ```
  cd web && npm test                    # the page's unit and component tests (Vitest)
  cd desktop/src-tauri && cargo test    # the desktop app's own tests
  ```

- The Windows app is in `desktop/`: [Tauri](https://tauri.app) 2
  ([ADR 0004](docs/adr/0004-tauri-desktop-capacitor-mobile.md), [ADR 0009](docs/adr/0009-desktop-app-dependencies.md)).
  It shows the page, on its own database: a SQLite file in `%APPDATA%\LifeStats-dev`, filled with the demo the first
  time, never the installed app's folder ([ADR 0012](docs/adr/0012-where-the-database-lives.md)). Run from source, it
  is "Life Stats (dev)", with an identifier of its own. It needs Rust, the MSVC build tools and Node.js (see
  [docs/dev-setup.md](docs/dev-setup.md)):

  ```
  cd desktop
  npm ci                                                                   # the pinned Tauri CLI
  npm run dev                                                              # run it from source, with the page's dev server
  cd src-tauri; cargo test                                                 # the app's own tests
  ```

  Releases are paused while the app is rebuilt: `.github/workflows/release.yml` runs only when started by hand,
  and comes back for the first usable version. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

- Changing the code. The repository holds the code only, never `data/`. `main` is protected: a change goes in
  through a pull request, merged once CI is green.

  ```
  git switch -c fix/short-name          # a branch for the change
  git add -A
  git commit -m "fix: describe the change"
  git push -u origin HEAD
  gh pr create                          # then merge it on GitHub when every check is green
  ```

  In a fresh clone, turn the data check on once with `git config core.hooksPath .githooks`.

| Method | Path | |
|---|---|---|
| GET | `/api/config` | metric definitions |
| GET / PUT | `/api/settings` | style, mode, palettes, accent, layout, week start, font, text size and language (`{"accent": "teal"}`; PUT changes only what you send) |
| GET | `/api/entries?from=YYYY-MM-DD&to=YYYY-MM-DD` | days in a range |
| GET / PUT / DELETE | `/api/entries/YYYY-MM-DD` | one day (`{"values": {...}}`, with every metric of the config) |
| GET / POST | `/api/events` | timeline events; add one (`{"day": "YYYY-MM-DD", "title": "...", "text": "...", "tags": ["health"]}`) |
| PUT / DELETE | `/api/events/ID` | edit or delete one event |
| GET / POST | `/api/skipped` | values left blank on purpose; skip some (`{"day": "YYYY-MM-DD", "metrics": ["sleep"]}`) |
| DELETE | `/api/skipped/YYYY-MM-DD/metric` | undo one skip |
| GET | `/api/export/entries.csv`, `/api/export/events.csv`, `/api/export/data.json` | downloads |
| POST | `/api/import` | bring another Life Stats data folder into this one (`{"from": "C:\\...\\data"}`; `"check": true` only counts; a log in use is replaced only with `"overwrite": true`, after a backup to `<folder>-before-import-<time>`; `"backups": false` leaves its `backups/` behind). The source folder is never changed |
| POST | `/api/shutdown` | stop the server (what `--stop` calls; needs a JSON body) |
| GET | `/api/health` | `{"app": "life-stats", "ok": true}` once the server is up (reads no file) |

## License

Copyright © 2026 Tiago de Freitas. All rights reserved. The code is public to read, but no licence is granted:
using, copying, modifying or distributing it needs written permission. See [LICENSE](LICENSE).

The typefaces in `web/public/fonts/` (Geist, IBM Plex, Inter, Newsreader, Plus Jakarta Sans) are under the SIL Open
Font License; their licence texts are next to them.
