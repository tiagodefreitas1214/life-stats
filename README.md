# Life Stats

> **Rebuild in progress (since 18 Dec 2026).** Life Stats is being rebuilt around a local database, a metric
> creator, year goals and more. Until the first usable version, `main` is the rebuild as it stands, and the sections
> below describe it, except **Install on Windows**, which is the last usable version,
> [0.2.0](https://github.com/tiagodefreitas1214/life-stats/releases/tag/v0.2.0).

A private log of the numbers behind your days, with the statistics to make sense of them over months and
years. Each evening you log what you track (sleep, habits, study, mood, anything you define), and Life Stats
turns it into charts, records and streaks, with a timeline of what was going on in your life when the
numbers changed.

It runs on your own computer. Your log stays in one folder on your disk: no account, no cloud, no tracking.

![Stats: a month of study hours, each day and the total so far against the goal, and a card per metric](docs/stats.png)

## What it does

- **Log** — one row per metric, grouped by category, each answered in place: a tick, two words, **+1**, or a
  button that opens the row, one at a time, on its buttons, its bar or its number.
  - One press answers at once. A number you move or type is stored only with **Done**, or Enter. Close the row any other
    way and it isn't, and a message says so, with **Recover** to put it back. **Clear** takes a stored answer back, with
    Undo.
  - **The ring** beside the name shows how the goal is going, with a sign and a word (a check for met, "Behind", "Not
    reached"), and the line under the name says it in numbers: "1 of 5 h this week". A metric without a goal has a
    small drawing of its last seven days there. Press either to see the metric in Stats, on that week, month or year;
    Back returns to where you were.
  - What a day with nothing logged would count as (a 0, a "No", the lowest level) shows quiet, and is stored only
    once you keep or change it. Opening a row stores nothing.
  - A number offers up to four of the values you use most, once there are enough to choose from.
  - A metric counted with **+1** (cups of coffee, glasses of water) shows the day's total beside the **+1** button:
    each tap is saved on its own, so quick taps all count. Pressing the total opens it to correct it: one tap less
    takes back the newest, and the others keep their times.
- **Stats** — any range, from this week to all time, with arrows to the one before: every metric over time (or two
  together), as a line, as capsules for what adds up, or as a calendar with a circle per day; a card per metric with its
  goal's ring and its change against the previous period; a year of months and the days of the week at a glance; and
  **how your metrics move together**, in plain sentences and with the honest caveats a correlation needs. An **"i"** on
  each of these parts, but not on the cards, says how to read what is drawn there now, with a small made-up example.
- **Records**, behind each card of Stats: press a card and it turns to its streaks, its best calendar weeks (Monday to
  Sunday) and months, its highs and lows, all from the days you actually logged. It stays turned until you press it
  again, so you can read several at once.
- **Timeline** — the events and circumstances that explain your numbers: a new job, a move, an illness, a
  trip. Tagged, searchable, and shown on the charts, so a dip makes sense years later. Under each month are three of
  its numbers, with the change from the month before; a press opens all of them. An event deleted can be undone.
- **Year goals**, the second side of the Timeline: something big to reach by a day you choose, or with no last day, apart
  from the daily metrics. A sum (12 books, 5,000 €), a value to reach (75 kg), an average (an 8 in a course), a list of
  things to tick, or something that is done or not. Each has a card that says how it is going and what it takes from
  now on ("1 a month"), and you write in it right there. A goal reached is celebrated, and put on your Timeline.
- **Settings** — one look in four palettes (Blue & violet, Coral & indigo, Green & amber, Ink & mint), each light and
  dark, with text that stays readable in all eight (WCAG AA contrast); the text's size (small, normal or large);
  English or Spanish (Español), or whichever of the two your system prefers. Under them, a line for each list says what it
  holds and opens it on a screen of its own: metrics and categories, lists, paused, archived, deleted, export, import.

| Log | Timeline |
|---|---|
| ![Log: a row per metric with its goal's ring, and Sleep open to type its hours](docs/log.png) | ![Timeline](docs/timeline.png) |

| Year goals | One of them, open |
|---|---|
| ![Year goals: a card for each, with how it is going, and the ones reached under them](docs/goals.png) | ![A goal open: what it takes from now on, month by month, and what was written](docs/goal.png) |

| How your metrics move together | Settings |
|---|---|
| ![How your metrics move together: the strongest links, and one pair explained](docs/correlations.png) | ![Settings](docs/settings.png) |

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

This opens the page as it is being rebuilt, on a database inside your browser. The first time, it opens on the
welcome screen: choose what to track (a template, or one of your own), look around with the demo (five months of
made-up days; nothing you do there touches a real log, and "Start my own" removes it), or import a copy. **Settings →
Export a copy** makes one JSON file with everything, plus the days and the timeline as CSV for a spreadsheet; none of
them is encrypted. **Settings → Import** takes such a JSON file in place of the demo, and never over a log of your own.

## Run it from source

On Windows, the app above is the way to use Life Stats. Version 0.2.0 also ran from source, on a small Python
server: its code and instructions are in the [v0.2.0 tag](https://github.com/tiagodefreitas1214/life-stats/tree/v0.2.0).
The rebuild removed that server ([ADR 0014](docs/adr/0014-retire-the-python-server.md)): the page now keeps its data
in its own database.

## Your data stays yours

Your log is one SQLite database on your own computer. There is no server and nothing is sent anywhere: the page
reaches its database through the Windows app's two storage commands, or through a worker in the browser.

| What | Where |
|---|---|
| Every day you log, every metric with its whole history, the timeline and your settings | One database. With the Windows app built from this repository: `lifestats.sqlite` in `%APPDATA%\LifeStats-dev` (paste that into the Explorer address bar to open it), or in the folder given with `--data <folder>`. In a browser: that browser's own storage for the page's address, so another browser or address has a log of its own |
| A copy of the look (palette, mode, text size), so the first frame already has it | The browser's storage for the page; the settings in the database are what count |
| Exports: the whole database as JSON, the days and the timeline as CSV | Where you save them, from Settings → Export a copy. They are not encrypted |

- The installed 0.2.0 app keeps its log in `%APPDATA%\LifeStats`. Nothing built from this repository opens that folder,
  a copy of it, or a folder holding its `tracker.db`, before 0.7.0.
- One window at a time: a second browser tab finds the app open in the first and leaves the database alone.
- Each save is one transaction, written before the page says **Saved**; a failed save says so and offers **Retry**.
- An import fills an empty database (the welcome screen's "Import a copy"), or replaces the demo once you say yes; it
  never overwrites a log of your own.
  The whole file is checked before anything is written, and it is written in one transaction. To move to another
  computer, export the JSON and import it there.
- Your log never ends up in a repository: `.gitignore` leaves out `data/`, databases, backups, logs, exports and
  `.env`, and as a second lock a pre-commit check in `.githooks/` refuses any commit holding one, even one added with
  `git add -f`.

## Make it yours

Every metric is made and changed in the app: the demo's 23 are only examples. No change and no undo ever alters a
value you logged.

- **The first time,** the app opens on the welcome screen, in place of the tabs: the templates by group (each opens the
  creator filled in, on its last screen) or "Create your own", "Look around with made-up days" (the demo), "Import a
  copy", and, last, the language, the colours, and light or dark. The first metric you save makes the log yours, and
  the tabs come, on the Log with its row.
- **The first days:** with one or two metrics the Log is one column, and the first yes or no says how it works until its
  first tap. In a week or month that had begun before the metric did, its goal is never "behind". Stats and the Timeline say in one line
  what they need while there is nothing to show, and so does each part of Stats that needs more days.
  While the demo is open, a line above every tab says so, with **Start my own**: one question, which offers the
  export first, then an empty log and the welcome screen again. Your look and language stay.

- **Make one** with "+ New metric", at the end of the Log or in Settings → Metrics and categories, in four steps:
  1. **Name,** or a **template:** 16 ready-made ones in four groups (Body, Mind, Habits, Cut down), found by a word in
     English or Spanish ("gym" or "gimnasio" finds Exercise). Choosing one fills in every step, with an icon, no goal and
     not required, and opens the last to look it over; the metric goes in the group's category (yours if you have one
     by that name, else a new one). Its name, description and levels follow the app's language until you change them;
     its unit is written once, in the language of that day. A template you already have offers to open it instead,
     and the same for a metric of yours by that name; one archived or deleted, to restore it, with every value.
  2. **How you answer:**
     - yes / no, with your own word for each;
     - an amount, with its unit, decimals and limits, typed (with the step of its − and +) or tapped +1;
     - a rating, with its lowest, highest and step, and how it looks on the Log: a bar, a number,
       or a button for each of up to 7 values. An amount between two limits can be a bar too;
     - levels: 2 to 10 named steps, the lowest first.
  3. **A goal, or none:** a card (No goal, Get to, Stay under, Stay between or None, which means none at all), then, where
     there is more than one way to count it, which: each day, in total, on average, or by days. Under it is one sentence
     to fill in, in your own unit, with its period and an optional ideal, and then how it will look on your Log, on a
     made-up day.
  4. **Save:** the row as the Log will draw it, to try, and a line of Stats. Then what a day with nothing logged
     is (it counts as "no", 0 or the first level; it stays blank; it repeats the last value; or an answer is
     required), its category (or "New category…", a name and a colour, made with the metric
     when you save), an icon (about 60, found by a word in English or Spanish), a
     colour (one of 8, or its category's), whether it is **Important** (it comes first in its category on the Log and
     in the days to fill in, marked "Important" with a pin; from the sixth one a sentence says that if everything is important,
     nothing is, and never stops the save), and under "Colour, first day and more" its short name, hint, which way is good,
     how it sums up, what it comes after and its first day.
- **Icons** show beside the metric's name on its Log row, its Stats card and chart, the Timeline's month in numbers
  and Settings → Metrics and categories. A level's name can be an emoji ("😀"); one with no letter or digit needs a description,
  which a screen reader reads.
- **Colours** draw the metric's icon, its card's edge, its chart line and its row in Settings, always beside its
  name. A metric without one takes its category's: the category's own, else one of the first five by its place;
  "Other" is grey. The 8 colours have one shade in light mode and one in dark, each at least 3:1 against the page,
  the cards and the controls in every palette (a test checks all 8 looks); they never colour text.
- **Change one** with Edit, in each Log row's menu (press its name) or in Settings → Metrics and categories. From the editor, a metric can also be
  archived or deleted; with changes not saved, it asks about those first.
  - It opens a card with everything in view: each line says what the metric is now, and opens that part alone. A line you
    change shows before and after, and nothing is saved until the end ("Save 2 changes").
  - Before you save, it says what will change, with counts from your log ("22 days from 1 Dec were logged on 0 to
    5…"). An edit that changes nothing writes nothing.
  - **For every day:** names, words, hints, the unit written differently, the category and the first day.
  - **From a day,** today or one you pick: a new type or range, a unit of another size, required, what a day with
    nothing logged shows, a goal, and levels added or retired.
    - The days logged before keep their own measurement, shown with a mark.
    - A new range is compared by percentage, and proposes the same goal on it (3 of 5 becomes 6 of 10).
    - A new type, or a unit of another size, starts again, so the editor offers "Start today instead".
  - **The past too:** a new goal can also replace every goal since the first day measured the same way.
    Before you save, the past is judged again with it: the streak now, the best streak, the weeks (or days, months)
    met, and the records that change. The same shows when levels are ranked again, since goals follow their level.
  - **Levels** can be renamed, reordered, added and retired. Once something is logged, a new order asks whether
    only the order on screen changes, or the ranking too (goals follow their level).
- **Order:** in Settings → Metrics and categories, drag a metric or a category by its handle, with the mouse or a finger, or
  use Move up and Move down in its "⋯". A metric dropped in another category moves there, where it was dropped, and that
  change of category is in History; the order itself is not. Near the top or the bottom of the window the page scrolls; Esc
  puts the row back. A search over the list finds a metric or a category by its name.
- **Categories,** in Settings → Metrics and categories: "New category", then its "⋯" has its name and colour, Move up and Move
  down, Pause, Archive and Delete, the last three with its metrics (below). Each new category gets a colour no other
  category shows yet, or "By its place". "Other" holds every metric with no category: it can be renamed, recoloured
  and moved, never archived or deleted, and with no name of yours it is called "Other" in the app's language. Two categories
  can't share a name (capitals aside). The Log, Stats and the Timeline follow their order.
- **Lists,** in Settings → Lists: your own selections of metrics ("Morning", "Gym day"), each with its
  metrics ticked and put in order, the ticked ones first: drag one by its handle, or move it with the arrow keys. A metric can be in several lists, and archived ones stay in theirs. On the Log a
  row of chips, "All" then your lists, shows only a list's metrics, in its order within each category; the device
  remembers the last one. Each category's count and the days to fill in still count every metric, and a line says
  how many required metrics the list hides that are still to answer, with "Show all" (no line when none are). With a list open, "Delete the whole day"
  still deletes every metric's values that day, and its question says how many are not on screen. Deleting a list
  never touches a metric: it happens at once, with Undo. A metric deleted and then restored is back in its lists.
- **History,** in each row's menu and in Settings → Metrics and categories: every change, newest first, with its icon, its
  day and hour, and each field before and after.
  - **Undo** first says what it will do, with the same counts as an edit, and names what stays because a later
    change set it again.
  - An undo is a change of its own, so it can be undone too.
  - An undo that would no longer fit (a later change built on it) says which change to undo first, and writes
    nothing.
- **Archive,** in each Log row's menu, in the "⋯" of each metric and category in Settings → Metrics and categories and at the end of
  the card that edits a metric, happens at once: a message says what happened, with
  **Undo**. It touches no value. An archived metric is no longer asked for on the Log or in the days to fill in; it stays in
  Stats, after every other metric and with its records, in the Timeline (marked "Archived" in both) and in the exports. Settings → Archived lists it, with
  how many days it has logged and up to when, and **Use again**.
  - **A category** is archived with its metrics, and Use again brings back exactly those, not one archived on its own
    before. One of its metrics used again alone brings the category back with only that one.
- **Pause,** in each Log row's menu ("Pause…"), in each category's menu on the Log (press its name), and "Pause everything…" under the
  Log's rows and in Settings → Paused: from today or a past day, for today only, a week, a
  month, until you resume it, or between two dates (the last may be a day to come). It says which day it comes back. A paused row is greyed, says "Paused until 5 Jan" (or "Paused"), and has **Resume** while
  the pause covers today; it can still be answered. A paused day is never asked for later, and
  goals and streaks neither add nor break on it. A value you log on one stays, and counts in averages, totals and
  charts, and toward its week or month, which then counts only if met. For a "none at all" goal, a slip logged on a
  paused day still counts as a slip. Metrics already paused on those days are left as they are, and the message says
  how many. Resume makes yesterday the last paused day. The message offers **Undo**; Pause and Resume are each an
  entry in History. Pausing past days never touches a value. Settings → Paused lists what is paused today, until when, with Resume.
- **After…** ("Comes after", under "Colour, first day and more" of a new metric and "More" of one you edit): one metric this one follows, such as Journal after Coffee. Once
  Coffee has a value or a Yes on the Log, its row says **Next: Journal**, which opens Journal's row. It
  never moves the page or opens anything by itself, and doesn't show when Journal is answered, skipped, paused or
  archived. A metric can't come after itself, and a circle is refused with the metrics on it named. Deleting either
  hides the chain until it is restored; erasing either removes it.
- **Delete,** in the same places, for a metric or a category, asks once when
  anything was logged. The question says what goes, counted ("5 metrics, 640 values on 134 days", the names, the goals and
  History), the day it is erased for good (7 days later), and until when it can be restored. It offers "Archive
  instead" (not for something already archived) and the export of everything. Delete stays off until the name is typed as it is
  shown (extra spaces don't matter).

  A metric with nothing ever logged, or a category whose metrics have
  nothing logged, goes at once, with Undo in the message. Either way it waits its 7 days in Settings →
  Deleted, with the day it is erased for good and **Restore**, which brings back every value, tap, goal and History
  entry. A category comes back with exactly the metrics deleted with it; one of them restored on its own comes back
  in "Other", and the rest still goes.
  - A deleted metric shows only there and in the exports (the days CSV has a column "Name (deleted)"). A chart, a
    comparison, a correlation pair or an address that named it moves on without it.
  - "Delete this day" on the Log removes only what the Log shows: an archived or deleted metric's value that day
    stays, so restoring brings back every value.
  - Once the 7 days have passed, the app erases it as it opens: every value and +1 tap, its history, goals and levels.
    Timeline events that mention it keep their words. Erasing and deleting a value or a day are the only ways a
    logged value goes.
  - Archive, Use again, Delete and Restore are each an entry in the metric's History ("with its category Mood" when
    the category took it).

- **A year goal,** on the Goals side of the Timeline: "New goal", in four steps, and it can start from one of six ideas (Save up,
  Run a race, Visit places, Reach a weight, Learn a language, Get a good mark), which bring no number of ours.
  - **How it is measured** is chosen once and doesn't change: add up to a number, reach a value (to end with it, or to get there
    once), an average, a list (all of it, or only some), or yes or no. A number typed as a time ("24:30", "100 h") makes it a time.
  - **Its days:** in 3 or 6 months, at the end of the year, any other, or until you reach it. It can have begun already.
    **Reminders** at the half, the thirds or the quarters of the way ask you on the Log to check it.
  - **Write in it** on its card: "+1", "Add", "Write", "Result" or "I did it!", each with its day and a note if you want. Quick
    presses on "+1" all count. Nothing is stored until "Done", and "Recover" brings back what was left without it. An item of
    a list is one press. Every one of them has an Undo.
  - **Press the card** to open it: what it takes from now on, month by month, and what you wrote, to change it or delete it.
  - **Edit** changes its name, number, days, reminders, tag, icon, colour, why, and whether it goes on the Timeline. **History**
    has each change with its Undo. **Abandon** takes nothing away, and "Take it up again" brings it back.
  - **When its time is over,** give it more time, or do it again as a new goal. A reached or an abandoned one can be deleted, and
    **Restore**, in Settings → Deleted, brings it back within 7 days with all that was in it.
  - **A goal can have one tag,** and an event several: 28 in six groups, and any of your own, with its colour.

## How the numbers work

- **Where the data starts** is worked out from the data: the earliest first day of any metric, or the earliest day
  logged. There is no start date to set. Each metric counts from its own first day.
- **What counts.** A metric's default (no, 0, its lowest level, or its own empty value) counts on a day you didn't
  log, once the day is over. A value kept from an earlier day is only shown, never counted. A day left blank,
  unanswered, skipped or paused is unknown and never counts as zero, nor as a "no".
- **Ratings, types and units.** A rating whose range changed (0–5, then 0–10) is compared by percentage and shown
  on today's range. A new type, or a unit of another size, starts again: averages and totals are kept apart on
  each side; the chart plots the measurement in force at the end of the range, marks the day it changed, and offers
  a button that shows the days before.
- **Rates are fair across ranges.** Totals and yes/no habits are shown per week, over the days that count;
  ratings, sleep and screen time as averages, with the lowest and highest day.
- **Goals and ideals.** A goal has its own period (a day, a week, a month, a year, or every N days) and may have an
  ideal beyond it. Stats reads it in two ways (ADR 0022). **Up to a week, or a part of a month,** each day and each week
  is judged alone: "goal met in 2 of 3 weeks", met when at least half were. **A calendar month or longer** is judged by
  its total, however it was spread, with the periods after it: "12 of 12 days · goal met in 3 of 4 weeks". A month asks
  for the whole weeks that fit in it, 4 in every month (for a limit it allows 5 from 29 days on), so whoever meets every
  week meets the month. Days before the metric began, paused, skipped or never answered ask for nothing. A star is the
  ideal, a check the goal, one arrow down in amber below it, and two in red at half of it or less. A limit that was
  passed has an exclamation mark in a circle, in amber, and in red once passed by half or more. Never colour alone. While no finished week was missed, a month is met or not judged yet, never below.
  A range inside a period still running (this week) shows its progress so far against the whole goal ("1 of 3 days so
  far"), and says "not reached" only once that is certain. "None at all" shows
  the slips and the days since the last one. When a goal's unit changes ("1 a day", then "20 a week"), only the
  periods since then count, in the new unit, and its streak starts again; a new target alone changes nothing.
- **Two picked dates,** of more than 7 days, count every day in them, and ask for the goal of that many days (ADR 0024):
  5 h a week over 18 days is 5 × 18 ÷ 7 = 12.9 h, and 3 days a week is 7.7, so 8 days, the nearest whole one. What the page
  says is asked is what decides. Two fair rules win over that sum, and the words then say it: whoever met every week that
  the dates touch met the goal, and while no finished week was missed it is never below. Two dates that are exactly a month,
  a year or another range of the list are read as that range.
- **The range** is a week, a month, 3 or 6 months, a year from January to December, all time, or two dates, which can be
  two events of the Timeline ("since the move"). Its arrows go to the whole week, month or year before or after, or by as
  many days as were picked. The change is against the period before, and against its same days while this one still runs.
- **The main chart** groups by day, week or month. An average (sleep, mood, weight) is a line: by day its 7-day average
  (once 4 of 7 days count) over a soft shape of the days; by week or month each one's own value, with its lowest to
  highest day as a band. What adds up (hours, cups, kilometres) is capsules from zero, one per day, week or month, and a
  month, a year or two picked dates have their total growing over them, "So far". A yes or no and levels are by day a
  calendar, and a year of them is twelve small ones, each under its month's name, which opens that month. By week or
  month, a yes or no is capsules of days done, and levels are columns: as high as their days, a part for each level.
  - In a calendar, a yes is a full circle and a "no" a small dot. A level fills its circle like a glass: empty is the
    first, full is the last, the same as on the Log. With a "none at all" goal it is the other way round: a day without is
    an empty ring, joined to the one before by a band, and a slip is filled, in amber.
  - In a column of levels, the days of the first one are left out where it means "nothing": with a "none at all" goal,
    where less is better, or where neither is and a day with nothing logged counts as it. Elsewhere they are an empty part
    at the bottom.
  - The line by day is named under the chart, "7-day average", before the shape, "Each day".
  - The line is pale while the goal isn't met, full once it is, and in the ideal's colour from the ideal on. The goal is
    a line of dots and the ideal one of dashes, and both step where the goal changed. Only whole weeks and months are on
    the line. For a goal by month the line has one colour, and each month its own bar, value and sign.
  - A calendar gives each week, or each month, its total and how its goal went, as the goal judged it, so the chart and
    the card always agree. A pause, a skip and a day that isn't asked for each have their mark; a day with nothing
    logged has none.
  - Point at a day, tap it, or use the arrow keys: its value, how its goal went, why it has no value, and what the
    Timeline says. A press holds it, with **Open in the Log**. **Show as table** lists it all.
  - Two metrics are two lines, each with its own scale, and no goal lines.
- **Months at a glance** is one calendar year, whatever the range: a cell per month of each metric. With a goal it is in
  its state's colour, with its sign and that month's average, per day or per week as the goal is. For a goal on set
  weekdays the number is the days done out of the days asked for ("6 of 13"), and for one every N days, the times ("2
  times"). Without a goal it fills like water, as high as its days were between the metric's lowest and highest value. A
  month with 5 days or more with nothing logged at all is marked as incomplete. Press a cell to open that month in the
  main chart.
- **By weekday** says how often something happens on each day of the week, or its usual amount. What counts is one rule per
  metric, and the sentence says it: a yes; your goal for each day, reached; a day without, for "none at all"; above the
  first level; or above your own average. "A clear habit" is a weekday at least 3.5 standard errors away from any day, and
  "probably a habit" 2.6, so that with many metrics chance alone almost never looks like one. It and the next part have a
  range of their own: 3 months, 6 months or all.
- **How your metrics move together** lists the strongest links in short sentences ("More Sleep, more Energy"), of all your
  metrics or of one, and explains any two that you choose. It measures the correlation (−1 to +1) of every pair with at
  least 7 days logged together, as is or with one day's delay (alcohol tonight, sleep tomorrow). Days with nothing logged at all
  are left out, so two +1 counters that both read 0 on days the app was never opened don't look linked; ratings
  count by percentage, and each metric as measured at the end of the range. A pair is said in one sentence, and then how
  the app knows: your days in two groups, the ones with more of the first metric and the ones with less, and what the
  second one was on average in each. Three drawings show it: the average of each group of days with the middle half of
  them, a dot for each day, or both over time. A yes or no and levels have a column for each answer. Each link gets a
  strength and a confidence (**Fairly consistent** when its 95% range excludes zero over 14+ days, **Tentative** on fewer,
  otherwise **Could easily be chance**, and the page says there is nothing reliable yet), checks for a shared trend over the
  weeks and for weekends, and what it could and couldn't mean. A correlation is a pattern in your log, not a cause. A
  button opens both in the main chart.
- **The cards** follow the range too: the figure, the change against the period before, how the goal went and a small
  drawing of the days, weeks or months. Over a year that is a line with a point per week in its band, a capsule per month,
  twelve circles for a yes or no, each filled by its share of the days and with their number, or a column per month for
  levels. While the range lies inside one period of the goal, its ring is the Log's; over
  more of them, it is what was reached of what was asked, and it closes only when the goal was met. The last card,
  Logging, counts the days fully logged: every required answer there, or skipped on purpose.
- **Year goals** are judged by the months of their term, or by its weeks when it is three months or less, each one 7 days after
  it ends: **going well** while you have at least what they ask for, **behind** under it, and **far behind** once what is left
  takes twice the pace it began with. A new one says "Just started" until there is something to judge. An average is decided on
  the last day, and until then says whether it is on target. A goal without a last day has only its percentage. What it takes
  from now on is what is left, shared among the time that is left and rounded up, so doing it gets you there. No goal is ever
  called failed, and none counts for the days to fill in or for the logging streak.
- **Records** are behind each card: press it and it turns, and stays turned until you press it again. A small card has
  its best and worst day and its goal's streak; **All 9** (as many as it has) widens it with every one, for all time or
  one year, and **Chart it** sends the metric to the main chart. A metric without records yet says what its first one
  needs. One that you left out of the records has nothing behind it: pressing its card charts it.
- **How records are counted:** they count a metric's default (no, 0, its lowest level) on an optional day you didn't log, once the day
  is over; a day left blank, unanswered, skipped or paused is unknown and never counts as zero. A rating whose range
  changed is read by percentage on today's range, and only days measured the way they are today count (a new type
  or a unit of another size starts again). A goal's streak counts in its own period: days for "2 L a day", weeks
  for "3 days a week", months for "4 days a month", times for "every 14 days", each judged by the goal it had then,
  and only since the goal last changed its unit (a past year counts in that year's unit);
  "none at all" has its own streak, where a single slip now and then doesn't break it. Today, until it counts,
  doesn't end a streak. Weeks are calendar weeks, Monday to Sunday, and months calendar months, so they compare like for like. A week's average needs 5 of its days, a month's 20. Of equal
  records the most recent is shown, with how often it was reached. "Best" and "worst" appear where the metric says
  which way is better; otherwise it's "highest" and "lowest".
- **Days to fill in** is one line at the top of the Log while there are any ("3 days to fill in"), with the year goals that ask
  to be checked or whose time is over ("3 days to fill in and 2 goals"); a press opens the
  list. First the days with a required answer left, newest first: **Fill in** goes to that day, and **Skip** leaves one
  answer, or all of them, blank on purpose. Then the days with nothing logged at all, in runs ("4 Dec to 6 Dec, 3
  days"), from where your data starts to yesterday: **Nothing to add** skips a run whole. Each is done at once, with
  Undo, and **Ask again** under Skipped brings it back later. A day skipped whole, or with everything paused, isn't
  listed. The day's menu (the three dots) opens the list even with nothing left, to see what was skipped.
- **The streak** at the top of today's Log counts the days on which you logged something that same day, however little.
  Filling in a past day never repairs it, and a day with everything paused neither adds nor breaks. "Fully
  logged days in a row" is a record, behind the Logging card in Stats.
- **Each category** on the Log says how many of the metrics that wait for an answer have one ("2 of 4"): required ones,
  and optional ones with no default. Once nothing in it is left to answer today, it folds to one line; a press opens
  it, and any category can be folded by hand. Nothing is stored for it.
- **Skip** means "it wasn't due, or I couldn't"; No or 0 means "I didn't do it". Each row's menu has **Skip**
  while nothing is logged that day, and the Log's foot has **Skip this day** (with a list open, "Skip the whole
  day": every metric, not only the list's). A skipped day neither adds to nor breaks a goal or a streak, and a value
  logged on it always wins. Stats says under the range how many of its days, from where your data starts to
  yesterday, had nothing logged ("Days with nothing logged: 3 of 30 · 1 skipped or paused"), the days the
  correlations leave out, and a metric with a goal says how many of the range's days were skipped.

## Development

- `web/` is the page, built by [Vite](https://vite.dev) into `web/dist/`
  ([ADR 0010](docs/adr/0010-frontend-toolchain.md)). It keeps its data in its own SQLite database
  ([ADR 0012](docs/adr/0012-where-the-database-lives.md)), in the data model of
  [ADR 0013](docs/adr/0013-data-model-version-1.md), schema version 6 since
  [ADR 0027](docs/adr/0027-a-checklist-with-no-positions.md) (version 5 in [ADR 0026](docs/adr/0026-year-goals-and-schema-version-5.md), version 4 in [ADR 0021](docs/adr/0021-schema-version-4.md), version 3 in [ADR 0018](docs/adr/0018-schema-version-3.md), version 2 in
  [ADR 0015](docs/adr/0015-goals-defaults-and-schema-version-2.md)), through `src/repository/`. In it: `index.html`, `src/style.css` (the list of the files in
  `src/styles/`; every colour and font is a token; the four palettes, light and dark, are token sets chosen by attributes on `<html>`, ADR 0020), the
  modules in `src/`, with the calculations (`stats.ts`, `correlations/maths.ts`, `records/calc.ts`, typed) kept free
  of the DOM, and the font and icons in `public/`. A new setting value goes in `web/src/settings/options.ts`,
  and a palette also needs its block in `styles/tokens.css`; the tests check that they agree. Every word the page shows comes from `web/src/locales/en.json` and `es.json` through `t()` in
  `web/src/i18n.ts` ([i18next](https://www.i18next.com)); a test checks that both files have the same keys and that
  every key is used. The logo is `web/public/icon.svg`; `tools\draw-icon.ps1` draws `web/public/icon.ico` and the app's
  `icon.ico` from the same numbers.
- Working on the page, from `web/`:

  ```
  npm ci                # once: the pinned tools
  npm run dev           # the page from src/ with live reload, at http://localhost:5173, on its own database
                        # in the browser (the welcome screen the first time; ?demo-days=150 fills the demo)
  npm run build         # web/dist/, the built page
  npm run check         # types, lint, formatting, unit tests and build, as CI runs them
  npm run e2e           # end-to-end tests on the built page (port 8790), each on a new database filled with
                        # the demo, in Edge on Windows; they also save screenshots of every view in each palette to
                        # test-results/screenshots/
  ```

- Tests, which run on throwaway data:

  ```
  cd web && npm test                    # the page's unit and component tests (Vitest)
  cd desktop/src-tauri && cargo test    # the desktop app's own tests
  ```

- The Windows app is in `desktop/`: [Tauri](https://tauri.app) 2
  ([ADR 0004](docs/adr/0004-tauri-desktop-capacitor-mobile.md), [ADR 0009](docs/adr/0009-desktop-app-dependencies.md)).
  It shows the page, on its own database: a SQLite file in `%APPDATA%\LifeStats-dev`, on the welcome screen the first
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

The typeface in `web/public/fonts/`, Inter, is under the SIL Open Font License; its licence text is next to it.

The metric icons in `web/src/icons/lucide/` and the interface's in `web/src/icons/interface/` are
[Lucide](https://lucide.dev)'s, copied unchanged from its release 1.96.0, under the ISC licence (those derived from Feather also under MIT). Their licence is next to them and in
`web/public/third-party-notices.txt`, which ships with the page (ADR 0017).
