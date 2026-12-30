# Changelog

Every notable change to Life Stats, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html): 0.x until the public launch.

## [Unreleased]

### Changed
- Changing section is at least twice as fast, and grouping the main chart by day, week or month at least four times.
- One look instead of three styles, in four palettes (Blue & violet, Coral & indigo, Green & amber, Ink & mint), each
  light and dark, with Inter for every text and number.
- Weeks always run Monday to Sunday.
- The bar has four sections, Log, Stats, Timeline and Settings, each with its icon: at the top on a laptop, always in
  view, and along the bottom on a phone.
- A rating, or an amount between two limits, says how it looks on the Log: a bar, a number, or a button for each value.
  One comes already picked: buttons up to 7 values, the bar up to 41, a number above that.
- The Log is made of rows in place of cards. Each has the ring of its goal, or a small drawing of its last seven days,
  one line that says how it is going, and its answer at the end; what needs more room opens the row, one at a time.
  Press a metric's name for its menu, and its ring to see it in Stats; Back returns to the same day and place.
- The Log starts with the streak of days on which you logged something that same day, and, on a laptop, how many goals
  are in each state this week. A category folds to one line once everything in it is answered; a laptop shows two
  columns.
- Missing data is no longer a page: the Log says "3 days to fill in", and a press opens the list, with everything done
  at once and an Undo.
- What is done to a whole day (deleting it, its days to fill in) is in the day's menu, and pausing a category in the
  category's. A save that fails stays in view, with Retry, wherever the page is.
- An amount offers the values you use most, and a number set on a bar can be typed too.
- The welcome screen shows the templates first, and ends with the language, the colours, and light or dark. The first
  days have their own screens: a Log of one column, and one line in Stats and on the Timeline that says what is missing.
- In Stats, a calendar month or longer is judged by its total: with 3 days a week, 12 days meet the month, however they
  were spread. The text gives the total first, then the weeks. Below the goal is amber, and half of it or less is red. A
  day or a week is still judged alone, and streaks and records don't change.
- Stats has a new range bar: a week, a month, 3 or 6 months, a year from January to December, all time or two dates, which
  can be two events of the Timeline. Its arrows go to the period before and after.
- The main chart is drawn again. The line is pale below the goal and full once it is met; what is done on days is a
  calendar with a dot per day; two metrics share one chart. A day is read with the mouse, a finger or the arrow keys, and
  opens in the Log.
- Records have no page of their own: each card of Stats turns to them when it is pressed, and stays turned, so several
  can be read at once. "All 9" opens every record of a metric, for all time or one year, and "Chart it" sends it to the
  main chart. The cards show the ring of the goal and follow the range; a new one, Logging, counts the days fully
  logged, and archived metrics come last.
- The day starts at 4:00 for everyone: a log at 1:00 still counts for the day before.
- Drawn icons in place of typed symbols. An important metric has a pin: the star is only for a goal's ideal.
- The gamepad, monitor and timer icons show the lines they were missing.
- What adds up (hours, cups, kilometres) is drawn as capsules from zero, one per day, week or month, and over a month, a
  year or two dates with the total growing above them, "So far".
- Months at a glance is one calendar year: each month in the colour of its goal, with its sign and its number ("6 of 13" for
  a goal on set weekdays), or filled like water when the metric has no goal. A press opens the month in the main chart.
- By weekday says in a sentence whether something is a clear habit of a day of the week, and How your metrics move together
  starts from the strongest links, in plain sentences. Both keep a range of their own.
- An open row of the Log saves only with "Done" or Enter. Closed any other way it stores nothing, and says so, with
  "Recover". One press on a tick, a word, a level or "+1" still answers at once, and "Clear" has an Undo.
- "+1" is one button with two numbers: the day's total, which opens the row, and what a press adds. Lowering the total takes
  back the newest taps.
- A new metric asks one question, "What if you log nothing one day?", in place of "Required" and "If nothing is logged". A
  yes or no can stay blank too, and levels where more is better start blank.
- A level fills its circle like a glass, the same on the Log and in Stats, and from 6 months on levels are columns of days.
  With "none at all", a day without is an empty ring and a slip is filled, in amber.
- A year has a drawing for each kind of metric: a line of its weeks, capsules by month, twelve circles, or columns; and in the
  main chart twelve small months, each opening its own.
- Two picked dates count every day in them, and ask for the goal of that many days.
- A limit that was passed has a sign of its own, in place of an arrow down. So has a slip on "none at all", and "Stay
  between" not met says "−", with no direction.
- Every date is picked on the app's own calendar, or typed in many ways ("3 oct", "yesterday"). On the Log it marks the days
  that still have something to fill in. Two dates in Stats are picked on one calendar, and nothing changes until "See 16
  days".
- Every menu says whose it is, and a metric's has the same choices everywhere. It is always seen whole, and on a phone it
  comes from the bottom.
- A new metric is made in four steps, Name, Answer, Goal and Save, in one frame that never changes size. One field names a
  metric of your own or finds a template. The answer is tried on the Log's own row, and so is the finished metric. A goal is
  a card and one sentence, with how it will look on your Log, in place of seven kinds.
- Edit opens a card with everything a metric is. Each line opens that part alone and shows before and after, and one save
  at the end says how many lines change.
- The Timeline starts with your events. Its form opens beside them, or as a sheet on a phone, each month shows three
  numbers that open into all of them, and a deleted event has an Undo.
- An event has 28 tags to choose from, in six groups with their colours, in place of six. Work and study are now two, and
  Milestone isn't offered any more, though an event that has it keeps it. The row of tags above the events shows only those
  in use.
- Settings has a short first page, and each long list has a screen of its own, with its own address.
- History says what each change was in its title, and Undo says first what it will do, in the same sheet.
- Deleting asks one question, with the name typed, in place of two. A pause has four lengths, or two dates, and says the
  day it comes back.
- The app asks with its own questions, never the system's.
- Days, sections, screens and rows move to where they go, and nothing makes you wait: every press counts while they move.
  With "reduce motion" on, nothing moves.

### Added
- **Year goals,** the second side of the Timeline: something big to reach by a day you choose, or with no last day. Five kinds: a
  sum, a value, an average, a list, and done or not. Each has its card, with how it is going, what it takes from now on and the
  button that writes in it.
  - They are made in four steps, from one of six ideas if you want, and tried on their own card before they are saved.
  - Open, a goal shows its months, its values or its list, and everything you wrote, to change it or delete it.
  - Reminders, and the end of their time, show on the Log's notice beside the days to fill in.
  - More time, doing one again, abandoning it, its History with Undo, and a Restore for 7 days once it is deleted.
  - A goal reached is celebrated, and goes on the Timeline as an event.
- Tags of your own, with a colour, for events and goals, in one sheet with a search.
- An "i" on four parts of Stats says how to read what is drawn there, with a small made-up example.

### Fixed
- A quick press on "+1" that began just as the one before it was saved is no longer lost.

### Removed
- The range "12 months", as "Year" stays, and the "Undo +1" button.
- The Log's "Jump to a category" chips.
- The styles Field Notes, Graphite and Daylight, their light and dark palettes, the accents, the choice of cards or
  compact rows, the choice of font, and "Week starts on".
- `tools/upgrade_config_phase1.py`, which brought a config from before Phase 1 up to date (Anger's levels, Sadness):
  it has done its job. A config that still needs it can be updated with 0.2.0's copy of the script.
- A `config.json` next to `lifestats.py`, where the config lived before `data/`, is no longer copied into a new data
  folder: a new folder always starts from `config.example.json`.

## [0.2.0] - 2026-12-14

Life Stats in Spanish, with settings for reading: the day weeks start on, the font and the text size. The page was
rebuilt on React and TypeScript underneath, and looks and works as before; the data model that will sync the log
across devices is designed and tested, though not used yet. Install it over 0.1.0: your log stays where it is.

### Added
- **Spanish.** Settings → Language chooses System, English or Español; System follows the language Windows or the
  browser prefers (Spanish if it comes first, otherwise English). The page switches at once, without a reload, and
  dates and numbers follow it (7 de diciembre, 2,5). The default event tags and the "Other" category are
  translated; names you wrote yourself (metrics, categories, tags, events) stay as you wrote them. Messages from the
  server and the app's File menu are still in English.
- **Reading settings.** Settings → Reading chooses the day weeks start on (Monday or Sunday), the font of the text
  (the style's own, Geist, IBM Plex, Inter, Newsreader or Plus Jakarta Sans; numbers keep the style's own) and the
  text size (Small, Normal or Large). The week start applies everywhere weeks are counted: This week and Last week,
  the calendar weeks in Records and weekly goals, week bars in the charts, the Log's "This week" line and the order
  of By weekday. The text size scales every text on the page, charts included.
- The tabs work from the keyboard: once a tab has the focus, the arrow keys move to the next or previous one, Home
  and End to the first or last, and the tab you land on opens. Screen readers announce them as tabs, each tied to its
  section.
- Stats also keeps the chart's Day / Week / Month choice in the address, and the pair you pick under How your metrics
  move together as soon as you pick it, so a reload or a bookmark comes back to them.

### Changed
- Records says "1 day" instead of "1 days" when the logging streak is one day long.
- A record's name stays in one piece when the note under its value is long; the note wraps instead of running over it.
  A square in the correlation grid grows instead of cutting off its words.
- A new config, and `tools/upgrade_config_phase1.py`, give **Anger** the levels None, Low, Moderate and High
  (before: "A little" and "A lot" in a new config, Spanish words from the script). An existing log is not changed.
- The build and release workflows use actions that run on Node 24 (`actions/cache` v5, `upload-artifact` v6,
  `download-artifact` v7), as GitHub retires Node 20.
- `.gitignore` also leaves out PDF files, so a document dropped into the folder can't be committed by mistake.
- The page moved from `static/` to `web/` and is now built with Vite into `web/dist/`, with TypeScript, ESLint,
  Prettier and Vitest
  ([ADR 0010](https://github.com/tiagodefreitas1214/life-stats/blob/main/docs/adr/0010-frontend-toolchain.md)).
  It looks and works exactly as before. Running from source needs the page built once (`cd web`, `npm ci`,
  `npm run build`); without it the server shows how. `tools/build_server.py` builds the page before the exe.
- The page runs on React
  ([ADR 0003](https://github.com/tiagodefreitas1214/life-stats/blob/main/docs/adr/0003-react-typescript-ui.md)),
  and reaches its data through one interface, so a later version can keep it on the device instead of in a server.
  It looks the same.
- The new data model, for a log kept on each device and synced
  ([ADR 0011](https://github.com/tiagodefreitas1214/life-stats/blob/main/docs/adr/0011-data-model.md)):
  one row per value, with ids made on the device and times in UTC, and a converter from today's export with nothing
  lost. The app doesn't use it yet.

### Fixed
- In compact rows (Settings → Metrics), a slider's bar no longer grows and shrinks as you move it, press − or +, or
  clear it: the number beside it keeps one width, "/ 10" stays and Clear keeps its place. While a slider is unrated,
  "not rated — drag to rate" shows when you point at it.
- The Log's category bar lets the page's background and texture show through at the top of the page; it gets its
  soft background and shadow only while it is stuck over the cards.

## [0.1.0] - 2026-12-02

The first version as a Windows app.

### Added
- **The Windows app.** An installer (`Life-Stats_0.1.0_x64-setup.exe`) puts Life Stats in the Start menu and opens
  it in its own window, with no Python or terminal needed. It installs for your Windows account only, without an
  administrator prompt. Your log lives in `%APPDATA%\LifeStats` and stays there when the app is uninstalled or
  updated.
- Opening Life Stats a second time brings the open window to the front.
- **File → Import from a folder…** brings an existing Life Stats data folder into the app. It shows what it found
  and asks first, keeps a copy of what the app held (`%APPDATA%\LifeStats-before-import-…`), compares the counts
  after copying, and never changes the folder it imports from.
- Mood is rated from 0 to 10: 0 is the worst possible day, or "none at all" where higher is worse. Two new mood
  metrics: **Anger** (four levels) and **Sadness** (0 to 10). `tools/upgrade_config_phase1.py` brings an existing
  config up to date, after a backup.
- The server runs inside the app: a free port (`--port 0`) reported in a port file, `--parent-pid` so it never
  outlives the app, `GET /api/health`, `POST /api/import`, and the data in `%APPDATA%\LifeStats` when packaged
  as `lifestats-server.exe`.

### Changed
- Running from source (`py lifestats.py`) is now for development and the demo; the Windows app is the way to use
  Life Stats day to day.

### Removed
- `make-shortcut.ps1` and the Start-menu shortcut it made, which started the Python server. The installer's
  shortcuts replace them. Its icon drawing moved to `tools/draw-icon.ps1`.

### Fixed
- A one-time config backup (`config-before-*.json`) no longer takes the place of one of the 30 daily backups.

[Unreleased]: https://github.com/tiagodefreitas1214/life-stats/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/tiagodefreitas1214/life-stats/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/tiagodefreitas1214/life-stats/releases/tag/v0.1.0
