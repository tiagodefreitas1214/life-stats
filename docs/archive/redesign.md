> **Archived on 29 December 2026** (step E.3), as it was. The user has checked all of it since. The rules that still hold are in `docs/specs/`, and what waits for 0.7.0
> in `docs/plans/before-0.7.0.md`. Its links and paths are those of then.

# Redesign

**Status:** session 1 of 3 is built and checked by hand (24 and 25 December 2026). Session 2 is built (25 and
26 December 2026) and checked by hand. Session 3 is split in two: 3a is built (26 and 27 December 2026) and checked by
hand, and 3b is built (27 and 28 December 2026). **What is left is to check 3b by hand:** the Redesign is done once the
user says so.

The design is [`docs/specs/design.md`](../specs/design.md); why there is one look is in
[ADR 0020](../adr/0020-one-look-four-palettes.md). This file says what is built, what was decided on the way, and what
the user has to check by hand.

## Resuming in a new session

Read `CLAUDE.md`, `docs/specs/design.md` and this file, then
`gh issue list --milestone "Redesign (after Phase 5)" --state all`. The first step below without a tick is the next one.
If its issue is closed, it only needs its tick.

## Session 1: the base, the Log and the first half of Stats

One issue, one branch and one PR each, in this order.

- [x] **R.1** The design in the repository
- [x] **R.2** One look in code, and weeks from Monday
- [x] **R.3a** Interface icons
- [x] **R.3b** Parts, and the developers' page
- [x] **R.3c** The goal ring: its calculation
- [x] **R.3d** The goal ring: its drawing
- [x] **R.4a** The bar
- [x] **R.4b** New data: schema version 4
- [x] **R.4c** Log: rows and answering, and from the ring to Stats
- [x] **R.4d** Log: around the rows
- [x] **R.4e** A new user's first days
- [x] **R.5a** A month judged by its total
- [x] **R.5b** Stats: range and main chart
- [x] **R.5c** Stats: cards and records

## Session 2: what the check found, and the rest of Stats

One issue, one branch and one PR each, in this order. The pictures are in
[`docs/specs/design/session-2/`](../specs/design/session-2/README.md).

- [x] **S2.1** The design in the repository
- [x] **S2.2** Tests that don't disturb each other
- [x] **S2.3** Faults of the page and the window: the bar under the mouse, a card pressed while it turns, the window's size
- [x] **S2.4** Faults of the look: buttons, fields, the second line, rows that cut their numbers, the calendar's numbers
- [x] **S2.5** A database from another version
- [x] **S2.6a** Answering on the Log: ratings and amounts
- [x] **S2.6b** Answering on the Log: levels and two words
- [x] **S2.7** The Log's small drawings, and yes or no in Stats
- [x] **S2.8a** Amounts: the calculation
- [x] **S2.8b** Amounts: the cards
- [x] **S2.8c** Amounts: the main chart
- [x] **S2.9** Months at a glance
- [x] **S2.10** By weekday
- [x] **S2.11a** How your metrics move together: the links
- [x] **S2.11b** How your metrics move together: the chosen pair
- [x] **S2.12** The end: pictures in the README, the whole suite, the speed

## Session 3a: what the check found, a day with nothing logged, and the year

One issue, one branch and one PR each, in this order. The pictures are in
[`docs/specs/design/session-3/`](../specs/design/session-3/README.md).

- [x] **S3a.1** The design in the repository
- [x] **S3a.2** Faults of the look: the bar's handle, a label that stays, the sign of a passed limit, a low capsule, `?demo-days=`
- [x] **S3a.3** The app's own lists and switches
- [x] **S3a.4** The Log saves with “Done”: the logic
- [x] **S3a.5** The Log: an open row, “+1” and “Done”, the look
- [x] **S3a.6a** A day with nothing logged: the logic (ADR 0023)
- [x] **S3a.6b** A day with nothing logged: the look
- [x] **S3a.7a** Levels and “none at all”: the days
- [x] **S3a.7b** Levels: the columns
- [x] **S3a.8a** The year: the ranges
- [x] **S3a.8b** The year on the cards
- [x] **S3a.9** The year in the main chart, and the line with its legend
- [x] **S3a.10a** Two picked dates: the calculation (ADR 0024)
- [x] **S3a.10b** Two picked dates: the words and the drawing
- [x] **S3a.11** Months at a glance counts what was asked
- [x] **S3a.12** The “i”: how to read a chart
- [x] **S3a.13** The end: pictures in the README, the whole suite, the speed

## Session 3b

What the check of 3a found, the app's own calendar, the creator, Timeline, Settings, History, deleting and pausing (R.6),
movement (R.7), and the final check (R.8). One issue, one branch and one PR each, in this order. The pictures are in
[`docs/specs/design/session-3b/`](../specs/design/session-3b/README.md).

- [x] **S3b.1** The design in the repository
- [x] **S3b.2** The menus
- [x] **S3b.3** Four corrections in Stats
- [x] **S3b.4** The calendar: the part, the Log and every form
- [x] **S3b.5** Two dates in Stats
- [x] **S3b.6** The app's own questions
- [x] **S3b.7** The creator: the frame, Name and Answer
- [x] **S3b.8a** The creator: the goal's form
- [x] **S3b.8b** The creator: the goal's look
- [x] **S3b.9a** The creator: Save
- [x] **S3b.9b** The card that edits
- [x] **S3b.10** Timeline
- [x] **S3b.11a** Settings: the first page, its screens and their addresses
- [x] **S3b.11b** Settings: metrics and categories, lists, paused, archived and deleted
- [x] **S3b.12** History, deleting (ADR 0025) and pausing
- [x] **S3b.13** Movement, and the older classes gone
- [x] **S3b.14** The end: the final check, the pictures in the README, the speed

What the review of 3b found:

- [x] **S3b.15** A press keeps its button while the page moves
- [x] **S3b.16** A menu is always seen whole, and the same card for the four empty screens of Settings

A screen may keep its old look between two steps. Nothing that works stops working on `main` without a line under
“Bridges” with the step that brings it back.

## Bridges, each with the step that removes it

None left.

## To look at again before 0.7.0

- **“Start from zero”,** on the screen for a database of another version, empties the same file, so the copy the user
  saved is the only one left. Real data comes back with 0.7.0: by then the old file has to be kept (S2.5).

## The app's own numbers

The same for everyone, each in one named place in the code. Everything else belongs to the user. A new one needs the
user's word.

| Number | What it decides |
| --- | --- |
| Half of the pace | “Far behind” in the ring |
| Half of what was asked, or a limit passed by half | Red in Stats |
| A second slip within 7 days, or a third within 30 | The end of a “none at all” streak, unless the goal is strict |
| 4:00 | When a day starts, unless a setting says otherwise |
| Up to 7 values | A rating starts with buttons |
| 8 to 41 values | A rating starts with the bar |
| 1, 7, 30, 90 and 365 days | The marks of a “none at all” ring |
| Half of N | “Far behind” for a goal of every N days |
| Half over | “Far behind” for an average over its limit |
| 4 values from the last 30 days, once 3 differ | Quick values of an amount |
| 4 days | The first average line on a chart |
| 7 days | The small drawings of a metric without a goal |
| Up to 2 metrics | The Log stays one column on a laptop, and nothing folds by itself |
| A weekday logged twice | “By weekday” shows in Stats (the page's own rule before the redesign) |
| 10 days | The main chart draws the 7-day average over the days (the page's own rule before the redesign) |
| Up to three months, up to a year, longer | The main chart starts with days, with weeks or with months. In place of the 45 and 200 days it had, which now only the cards use |
| Over 45 days, over 200 days | A card's small drawing goes by week, or by month (the page's own rule before the redesign) |
| Six months | The longest range a phone draws day by day |
| 90 days | The scale of the small drawings on the Log |
| 5 days with nothing logged | A month is “incomplete” in Months at a glance |
| 3 days | The waves of a month are smoothed three by three, and a month with fewer days logged is flat |
| 0.20 and 0.62 | Where the pale part of an amount's colours ends, and where the strong part starts |
| 3 px, 2 px | The narrowest capsule, and the lowest one, so a very small amount is never taken for a 0 |
| A quarter of the cell | The lowest month of a metric that keeps its last value |
| 6 of a weekday | Fewer is “too few to trust yet” in By weekday |
| 3.5 and 2.6 standard errors | “A clear habit” and “probably a habit”. With 23 metrics there are 161 weekdays to compare, so a looser mark finds habits in random days |
| Up to 5 | “Your clearest weekday habits” |
| 3 points | A weekday closer than this to any other day is “as on any day” |
| A fifth of the days | Each group along the “Average” line of a pair |
| About 4 days | The smallest of those groups, so a pair with few days has fewer of them. Under 7 days a group is pale and says “too few to trust yet”, as a pair needs 7 |
| 1.3 | How a level between the first and the last fills its circle: its place, to this power (S3a.5) |
| 42% | The palest tone of a column of levels (S3a.7b) |
| 7 days | A whole column of levels in 6 months (S3a.7b) |
| 46% | How strong the shape of each day is under an average (S3a.9) |
| The nearest whole day, a half goes up | What two picked dates ask for, in days (S3a.10a) |
| 3 | The events in view in “From an event”, before “More” (S3b.5) |
| 8 | The icons in view in the creator, before all of them are opened (S3b.9a) |
| 3 | The metrics of a month in numbers, before it is opened (S3b.10) |
| 7 days, and the same day of the next month | “A week” and “A month” of a pause: the day it comes back. Its last day is the one before (S3b.12) |

The 45 and 200 days of the cards also choose how an amount starts in the main chart over two picked dates, and up to
7 values also means groups side by side for a rating in a pair.

### Where “So far” has no line

The line of a goal is drawn only where it always agrees with the app's judgement. It can't for:

- “stay between”, “none at all” and “every N days”;
- a goal that counts days, on an amount: the chart adds the amount, the goal counts days;
- an amount asked for only on set weekdays: the app averages those days, and the chart adds them all;
- a goal by year seen in a month, or by month in a year with a broken month;
- a range where the goal changed kind, or the metric its way of measuring;
- **a single month or year** where line and verdict really differ. Example: every week was met, but the month's own days
  add up to less than four weeks. The app says “met”, and the words say that every week was.

A value logged on a paused day doesn't remove the line by itself.

## Safety list: the Log and missing days

Every row must be reachable at the end of R.4e.

- [x] Any past day, arrows and date
- [x] Lists, and the line “Morning hides 2 still to answer” with Show all
- [x] Important metrics first, with their mark
- [x] The menu: Edit, History, See in Stats, Skip or Ask again, Pause or Resume, Archive, Delete
- [x] A category's menu: New metric here, name and colour, order, Pause or Resume, Archive, Delete (S3b.2)
- [x] Pause a category or everything; Resume
- [x] Skip this day, and ask for it again
- [x] “Next: Journal”, after a habit
- [x] Delete this day
- [x] Typing the total of a +1 metric
- [x] Hints: undo +1, taps still being saved, kept from another day, outside its limits
- [x] Saved, not saved, Retry
- [x] Days to fill in, Skip, Skip all, Nothing to add
- [x] Skipped days, to ask for them again

## Safety list: Stats and Records, the part of session 1

- [x] Chart over time, 7-day average, goal and ideal lines, events
- [x] Every range, with arrows and dates: week, month, 3, 6 and 12 months, this year, all time, two dates
- [x] Group by day, week or month
- [x] Compare two metrics, and explain the pair
- [x] Lowest and highest day as a band, weekends shaded
- [x] Reading one day: value, average, skipped, paused, left blank
- [x] A metric measured another way before: the mark and “show those days”
- [x] Show as table, with a way to edit each day
- [x] Card per metric: figure, goal, small chart, change against the period before, periods met
- [x] Days with nothing logged, and how many were skipped
- [x] Archived metrics, last, with the word
- [x] Best and worst day, week and month; days in a row; periods at the goal and the ideal
- [x] Slips, last time, days without, days by level, steadiest week, most in a week or month
- [x] Records of one year or of all time
- [x] Days fully logged in a row

## Safety list: the creator, Timeline, Settings and the rest

Every single thing these screens let the user do before session 3b, read from the code on 27 December 2026. Each is ticked by
the step that keeps it, with where it is now. Nothing may be missing at the end.

**A new metric: Name**

- [x] Search the templates in both languages, accents aside, and see them by group
- [x] Choose a template: every step filled in, on Save (its whole card is pressed)
- [x] Name a metric of your own, and create it with that name whatever matches
- [x] A metric already yours with that name or template: open it; archived or deleted: bring it back (its card, first in the list)
- [x] Go back to any step already reached, with everything typed kept, each answer's own fields too
- [x] Close with something typed: it asks first

**A new metric: Answer**

- [x] The four answers, each to be tried: choose one, and the row under it is the Log's own. Choosing another loses nothing
- [x] Yes or no: your own words for each
- [x] Amount: unit; decimals, 0 to 3 or as typed; typed or with +1, and what each +1 adds; its step, also as a time; from and to (these three in “Limits and step”)
- [x] Decimals rise to fit the step; a step too fine is said
- [x] A new unit: the same one written another way, or one of another size
- [x] Rating: lowest, highest, step, a word at each end (in “Limits and step”)
- [x] Levels: 2 to 10, each with a name and a description; add, remove, move up and down; retire one in use and offer it again
- [x] Levels in another order: only on screen, or the ranking too
- [x] How a rating or an amount with two limits looks on the Log: bar, number or buttons (in “Limits and step”)

**A new metric: Goal**

- [x] No goal; reach; stay under; stay between; total; average; number of days; none at all, strict or not (five cards, and “How it is counted”)
- [x] Which days: every day, set weekdays, every N days; for a yes or no, a number of days a week or month too
- [x] A total and an average by week, month or year, at least or at most (“In total” and “On average”; the card says which side)
- [x] A number of days a week or month, at least or at most, each with a value or more, or or less (“By days”)
- [x] The ideal, only where the goal can have one; a level's too
- [x] The question when the goal and “which way is good” disagree, and the one about an average or a total (each in a card)
- [x] An example of each goal in words (now its ring and its line, under “How it will look on your Log”)

**A new metric: Save**

- [x] The preview: its row and its line of Stats, with an example or your last days (under the row, in one quiet line)
- [x] What a day with nothing logged is, with where it starts and why; how many past days “required” asks for
- [x] Category, a new one with its name and colour, and the group of a template (in “How it looks”)
- [x] Icon, with the search in both languages, and no icon (eight in view; the arrow has the rest); colour, or the category's (in “Colour, first day and more”)
- [x] Important, and the warning about too many
- [x] Which way is good, average or total, first day, short name, description, comes after (an archived or deleted one said) (in “Colour, first day and more”)
- [x] The warning about another metric with the same name (in “Before saving”, at the end)
- [x] Each mistake says its step and goes there
- [x] After saving, the Log on the new row, its control with the focus

**Editing**

- [x] Every field above, with the metric's own values, a template's words in the page's language (each in the part of its line)
- [x] What changes, before and after (on its line); each effect in words with its counts, and “Start today instead” (in “Before saving”)
- [x] From today, from another day, or since the start for a goal, with the past judged again (“The past too”)
- [x] A rating's new range proposes the same goal on it (the line “Goal” shows it at once)
- [x] Archive and Delete from the editor, asking about changes not saved (at its end, with History)
- [x] Opening it, from the Log and from Settings; changing nothing stores nothing

**History**

- [x] Every change with its date and hour, each field before and after, the user's words marked
- [x] Undo, which says first what it does, what stays because of a later change, or why it can't (a second page of the same sheet)
- [x] An entry undone says so; the undo is an entry too, and can be undone
- [x] Of an archived metric too

**Archive, delete and restore**

- [x] Archive a metric, or a category with its metrics, at once, with Undo; bring each back
- [x] Delete a metric or a category: what goes, counted (values, +1 taps, days, metrics, lists, “comes after”), the day it is erased
- [x] “Archive instead”, the export, and “move it first” for a metric of a category
- [x] The name typed, in either language for a template's; nothing ever logged: at once, with Undo
- [x] Restore within 7 days, a category with exactly its metrics, or one of them alone

**Pausing**

- [x] A metric, a category or everything, from today or a past day, to any later day or until resumed
- [x] Resume each, with Undo; how many were already paused; the word about slips
- [x] The row says until when, and has Resume

**Timeline**

- [x] A new event: its day (not to come), title, text and tags; a title or a text is needed
- [x] Edit and delete one; the tags of an old event that no longer exist stay on it. Deleting is at once, with Undo
- [x] Search in titles and texts, accents aside; filter by several tags; how many of how many
- [x] The events by month, newest first, each with its month in numbers, against the month before
- [x] No events yet: a line and the button; nothing logged that month: said

**Settings**

- [x] The four palettes, light, dark or the system's, text size, language, each at once, and how its save went
- [x] Every metric in use by category, with its goal in words (how it is answered is on the card that edits it)
- [x] New metric; Edit, Archive, Delete, Pause… or Resume of each metric (in its “⋯”)
- [x] Move a metric up or down (in its “⋯”), or drag it, also into another category; the same with a category
- [x] A category: make, rename and recolour (in a sheet), move, archive, delete; “Other” renamed, recoloured and moved
- [x] Pause everything, resume everything
- [x] Lists: make, rename, choose metrics and their order (in a sheet), move, delete with Undo
- [x] Archived categories and metrics: “Use again” (was Unarchive), Delete, History; deleted ones: the day each is erased, Restore
- [x] Export: everything (JSON), the days (CSV), the timeline (CSV); the warning that they are not encrypted
- [x] Import an export into the demo after a yes, or into an empty app; refused over your own log

**Around them**

- [x] The demo's line and “Start my own”, with the export offered (S3b.6); leaving the demo kept in memory
- [x] The welcome screen: templates, your own metric, the demo, the import, the look (as in R.4e; the creator it opens is S3b.7's)
- [x] A database of another version: its copy, the demo, or a new start after two yeses (S3b.6)
- [x] Every message with Undo, a deleted event's too since S3b.10; the days to fill in, from the day's menu and from Stats
- [x] Delete a day, or the whole day with a list open, saying how many values are not on screen (S3b.6)
- [x] Leave or close with something not saved: it asks first (S3b.6)

## The risks of session 3b, and the test of each

| Risk | Test | Step |
| --- | --- | --- |
| A goal can't be made any more, or opens as another | Goal rows made from the model, for the four answers, kept when the validator accepts them: row → screen → draft → the same row, then random ones; and the list of every goal the creator made before the change | S3b.8a |
| Opening the editor and saving changes something | Every template and every metric of the demo and of “extremes”: open each part, change nothing, and nothing is stored | S3b.9b |
| A menu misses a choice, or takes a press it shouldn't | A metric made in every way there is, with each answer, has the whole menu at once; a press on what was under a menu, on the first frame after it closes, with a real mouse | S3b.2 |
| Something is typed and lost | Closing each form with something typed, in every way there is; Back in the creator; a part of the editor | S3b.6, S3b.7, S3b.9b, S3b.10 |
| A date is read wrong | Every way of typing, in both languages; 29 February; the change of the clocks; a day that starts at 4:00; min and max | S3b.4 |
| Two dates still swap | 3 to 20 October, then From 10 November and To 25 November; and random pairs, pressed and typed | S3b.5 |
| The amber dots disagree with “Days to fill in” | One function, and the same days, with skips, pauses, “Nothing to add” and archived metrics | S3b.4 |
| Something changes behind a question | While one is open: another day, another section, the browser's Back, midnight, a second press | S3b.6 |
| A delete is easier than it was | The name with other letters, with spaces, in the other language; Enter; a category; the repository asked directly | S3b.12 |
| A movement takes a press, or never ends | Every movement ten times as long, and a press in the middle of each, on what moves: a section, two days, two palettes, a screen of Settings, a step of the creator, “All 9” and a neighbour, a row archived and its Undo, a row dropped. Then every screen with “reduce motion”: nothing moves | S3b.13 |
| An old address or link goes nowhere | Every address, and every sentence that names a place in Settings | S3b.11a |
| It works with the mouse only | Every screen with the keys alone, and with a finger | Every step with a drawing |
| Something can't be seen | The contrast of every new token, line, dot and band in the 8 looks | Every step with a drawing |
| It works for the demo only | “Extremes” and an empty database, at 360 px, in both languages | Every step with a drawing |
| Nothing fits a small window | 720 × 520 and 360 px, large text | Every step with a drawing |

## The risks of session 3a, and the test of each

| Risk | Test | Step |
| --- | --- | --- |
| A number typed is lost without a word | Every way of closing an open row, with and without a change: what is stored, and the message | S3a.4 |
| “Recover” puts a number in the wrong place | Recover after changing day, after Stats and back, after midnight, and after the metric was archived | S3a.4 |
| A press outside does something else too | With the mouse and with a finger: a press on another row's button closes one and opens the other, once | S3a.4 |
| +1 loses or repeats a tap | Quick taps, then a correction, then more taps; the times of the taps that stay | S3a.4 |
| A blank “no” changes an old result | A profile of today's metrics gives the same streaks, records and Stats before and after | S3a.6a |
| A choice isn't offered, or stays when it can't | Every answer × every goal: what is offered, where it starts, and that the user's own choice survives | S3a.6a |
| The Log and Stats disagree on how full a level is | One function; levels 2 to 10; a level added, retired or moved halfway through a range | S3a.5, S3a.7a |
| “Bad” disappears, or “none” is counted | The four cases of “is the first level nothing?” | S3a.7b |
| Two dates contradict the weeks inside them | Random goals and days over random dates: the two fair rules, and no line of “So far” against the verdict | S3a.10a, S3a.10b |
| The same days have two answers | Two dates equal to a month and to a year, beside Month and Year | S3a.10a |
| An explanation talks about a drawing that isn't there | Every range × grouping × kind of metric has its own text, in both languages | S3a.12 |
| Something can't be seen | The contrast of every new token, tone and outline in the 8 looks | S3a.5, S3a.7, S3a.9, S3a.12 |
| It works for the demo only | The “extremes” profile and an empty database, at 360 px, in both languages | Every step with a drawing |
| Nothing fits a small window | 720 × 520 and 360 px, large text | Every step with a drawing |

## The risks of session 2, and the test of each

| Risk | Test | Step |
| --- | --- | --- |
| A control works with the keys and not with the mouse | Every control of an open row, with a real mouse and with touch | S2.3, S2.6 |
| The chart and the words disagree | Random goals and days, over finished months and years | S2.8a |
| The numbers of two drawings disagree | The capsules add up to the end of “So far”, and to the figure on the card | S2.8 |
| A 0 and a day with no value look the same | Both, side by side, in every range | S2.8b |
| A drawing works for the demo only | The “extremes” profile and an empty database, at 360 px, in both languages | S2.8, S2.9 |
| A month looks incomplete, or whole, for the wrong reason | 4 and 5 empty days; a first month; a pause; a skipped week; the month still running | S2.9 |
| Something can't be seen | The contrast of every new token in the 8 looks | S2.4, S2.8b, S2.9 |
| A weekday habit found in random days | Random days and 23 metrics: a false “clear habit” in at most 10% of the runs | S2.10 |
| A pair of metrics breaks a drawing | Every pair of kinds, both ways | S2.11 |
| Nothing fits a small window | 720 × 520 and 360 px, large text | S2.3 on |
| Stats gets slower | `npm run perf` before the first PR and at the end | S2.12 |

## Decided on the way

What `design.md` left open, and what was chosen. The user checks these at the end of the session.

**R.2, one look and weeks from Monday**

- Correlations use the palette's main colour (together) and its second one (opposite), never past 42% so their text
  stays readable. How sure a pair is never uses a goal colour.
- Links and text buttons use the text colour with a line in the main colour under them: in light, the main colour as
  text falls below 4.5:1 over the glow.
- The logo's line and dot are both in the main colour.
- Already here instead of later: the content is 1160 px wide at most, and cards have no coloured edge. The coloured
  edges of the list in Settings stay until session 3.

**R.3a, interface icons**

- Six icons of `design.md` have a new name in Lucide 1.96.0, with the old one kept only as an alias: Archive's undo,
  the two alerts, History, Delete and Between. The files have the release's names; the table is in
  `web/src/icons/interface/README.md`.
- What stays typed, because it is text and not a button's sign: the arrow in “before → after”, the × between two
  metrics' names and in “× per week”, and “+1”, which is a number.
- A yes/no metric in the correlations reads “With Gym” in the table, and “Days with Gym: …” in the sentences, in place
  of “Gym ✓”. The two axes of the small chart lose their arrows.
- A chevron takes the place of the browser's triangle: down while closed, up while open.
- Edit, History, Skip, Pause, Archive, Delete and the like get their icon beside the word when their button or menu is
  drawn again, with the parts (R.3b) and the Log (R.4c).

**R.3b, parts**

- In light, a main button pointed at gets brighter by 1.06, not 1.12: at 1.12 its white words fall to 4.28:1. A soft
  button goes a little darker instead, since a brighter grey is closer to the page. Dark keeps 1.12.
- What is wrong with a field is written in the text colour, with the red sign before it; the picture has it in red.
- The fourth tone of a message is “something is wrong”, with `triangle-alert`.
- A menu shows one at a time and closes with Escape, a press outside or a choice. A sheet comes from the bottom edge up
  to 640 px wide, and sits in the middle above that.
- The old screens keep their old buttons until each is drawn again: the Log and Stats in this session, the rest in
  session 3.

**R.3c, the ring's calculation**

- **A week, month or year** shows as it stands today, or as it ended, whichever of its days is open on the Log. “Every N
  days”, “none at all” and “stay between” show the open day as it was.
- **A skipped day** lowers the pace of a goal to reach. It never makes a limit tighter: what was left is still left.
- **What is logged today stands,** for a yes or no, a rating and a level: a “no” on the last day needed is “Not reached”,
  as the judgement says. An amount can still grow until the day ends, so 1.2 of 2 L is on its way, never missed.
- **A daily limit** is met as soon as a value under it is logged today, as the app already judges it.
- **A required day nobody answered** leaves its finished period with no sign, in the main colour, because its answer
  could still change it. The same for “none at all” and a late “every N days”: the app never says “40 days without”
  over a day it knows nothing about.
- **A total or an average with a highest value a day** is “Not reached” as soon as the days left aren't enough, also
  from the first day: 100 a week with at most 10 a day.
- **“None at all”** closes its ring on each mark (1, 7, 30, 90 and 365 days) and then goes towards the next one. On the
  day of a slip it has no sign.
- **“Stay between” with an amount added in taps** starts each day at 0, so below the zone it is only on its way. Typed
  amounts and ratings are behind when they are outside.
- **A goal that changes unit inside a week** (from a week's total to each day) leaves that week with no sign, because
  nobody judges it. A pause already set for later in the week breaks it from now.

**R.3d, the ring's drawing**

- **The icon stays in the middle** of every ring, “stay between” too: its needle is a short pointer across the arc. The
  numbers some pictures have inside the ring are in the row's text.
- **The signs** are the ones of the icon list: Goal met is `circle-check`, as in the rest of the app, and Not reached
  is `minus`.
- **The ideal's ring** comes once the goal is met, and shows how far the ideal is. Before that it would be one more
  thing to read.
- **A limit opens from the top** as it is used, the other way round from a ring that fills. Past it, a thin grey ring.
- **A missed day of a daily goal** is grey and thinner, so its colour isn't the only difference from a day to come.
- **A ring never looks closed when it isn't:** it always leaves an opening. Behind or far behind with nothing done is a
  dot in its colour.
- **A metric without a goal keeps its icon,** above its small drawing. With no icon the drawing has the whole place.
- The “extremes” profile is `web/src/testing/extremes.ts`: 17 metrics at the limits of what the app allows.

**R.4a, the bar**

- **From 641 px wide it is at the top,** and up to 640 px at the bottom, where a sheet also comes from the bottom edge.
- **On a laptop** the pill is in the middle and the gear at the end of the line, inside the 1160 px of the content. The
  gear is the one icon that stands alone without being in the list of design.md: its name shows when it is pointed at,
  and screen readers say it.
- **Icons are 20 px beside a word** at the top, and 24 px for the gear and on a phone.
- **On a phone the app's name isn't shown** once there is a bar, as in the pictures: each screen has its own title.
  Stats has got its own, “Stats”, with the link to Records at its right.
- **Records keeps Stats chosen** in the bar. Pressing the chosen section goes back to it.
- **Profile's place:** five words fit at 360 px in both languages at the usual text size. With the large text and in
  Spanish they don't, so its step has to look at that.
- The bar changes at once when a section opens; its movement comes with R.7.
- The speed table's “Tab, Missing data” has no button to press any more, and “Tab, Records” presses its link in Stats.

**R.4b, new data**

- **Picking the choice that comes already picked stores nothing.** A rating from 1 to 5 later made 0 to 10 then starts
  with the bar, as any rating of that size does.
- **A choice that no longer fits** is drawn as the automatic one, and goes when the metric is saved. An example: an
  amount on a bar that loses its upper limit.
- **The question isn't shown where there is only one way:** an amount without both limits, a +1, a yes/no and levels.
- **A rating answered with a number** moves what is typed onto its nearest step, because it accepts no other value.
- **Deleting a metric, or the whole of a past day, never changes the logging streak.** Deleting all of today does,
  while it is still today.
- **Water has the bar in the demo.** About one day in twenty was filled in later, so the streak has breaks to show.
- The Log kept its old controls, with the new rule, until R.4c.

**R.4c, rows and answering**

- **Built in two parts:** the rows and how they are answered first, then from the ring to Stats.
- **One press answers** a tick, two words, “+1”, a button per value and a level; the last two close their row. Pressing
  the chosen one again takes the answer back.
- **In an open row,** the check keeps what is shown and closes. A default or the last value is stored that way, only
  when kept. The cross closes with nothing stored.
- **Clear is only for numbers and bars.** It has its own place in the open row, kept while there is nothing to clear, so
  nothing moves under the finger.
- **A +1 metric** has its total and “+1” in one pill. The total is quiet while it is only the default, and pressing it
  opens the row to type it. Undo is an icon before them, only while there is a tap to undo. Taps still being saved
  show as a turning circle after 0.4 seconds.
- **“+1” is for steps of one.** Another step says its size and unit: “+250 ml”.
- **Two words** take a line of their own on a phone, under the name.
- **The menu opens from the name,** with the metric's description and its whole line at the top.
- **What is cut first:** the state's sign and word are always whole. What is only said besides (“this month”) goes
  first, whole, and then the numbers are cut with “…”.
- **An average with a limit** says the average and “at most 4 h”, in place of what is left, which nobody can read in an
  average.
- **A mark in place of the numbers** when the day can't be read as the rest: another unit, outside its limits, or not
  readable.
- **The focus goes into the opened box** with a mouse or a pen. With a finger it doesn't, so the keyboard doesn't cover
  the quick values.
- **“Next: Journal”** also opens Journal's row.
- **Times read “7 h 45”** in the rows only. The rest of the app keeps 7:45 until its screens are drawn again.
- **In the creator,** screen 2 shows open what opens in the row, and screen 4's preview is the closed row.
- **From a ring, Stats shows that metric alone:** a comparison picked before goes, and the chart groups its days for the
  new range.
- **A ring on a past day** opens the week, month or year of that day by its two dates. The one still running is “This
  week”, “This month” or “This year”.
- **If the value can't be saved,** the Log stays open and says so with Retry (R.4d: the same message as any other save).
- **Back also gives the focus back to the ring.** The row left open is still open, except after a reload. Going to
  another day by hand and then forward and back returns to that day.
- **A reload on the Log opens today,** as before, also on a page reached with Back.

**R.4d, around the rows**

- **The day's menu** (the three dots at the top) has “Days to fill in, and skipped” and “Delete this day”. “Skip this
  day” and “Pause everything…” stay in view at the foot.
- **“Next day” stays in its place on today, turned off,** so nothing beside it moves. “Back to today” shows only on
  another day.
- **The calendar** is the browser's own, under its icon. With the keyboard the date itself shows, to be typed.
- **The category's name is inside its card,** as in the first drawings, which are newer than the sketch. The name opens
  the menu, with Pause; the rest of the line folds it. Folded, the whole line opens it.
- **A category folds by itself only on today's Log,** once its open row is closed and everything is saved. The choice
  made by hand lasts while that day is open, and nothing is stored. Today's finished categories are already folded when
  the Log opens again.
- **Two columns from 1000 px wide.** Each category goes to the shorter column so far, by its rows and in your order.
  Folding one never moves another to the other column.
- **The streak and “This week” are only on today's Log.** A streak shorter than the best one says the best too.
  “This week” counts each goal once, by the state of its ring; a paused metric isn't counted.
- **A day with everything paused** has the pause sign in the streak's week.
- **“Days to fill in” counts days,** and a day with nothing logged at all is said once, in its run, not again metric by
  metric. The first day that is over is there the next morning.
- **Each answer can be skipped alone** as well as all together, as the old page did.
- **The save's words** are in the top bar on a laptop, and at the foot on a phone. When it fails, a message with Retry
  stays at the bottom of the window until it is saved.
- **In light, a grey button on the page itself is as light as a card,** with a thin edge: that grey is almost the page's.
- **The dot of a category is round,** everywhere it shows.

**R.4e, a new user's first days**

- **The welcome screen's title** is the sketch's, “What would you like to understand?”. The top bar already says the
  app's name, so it isn't said twice. The demo and the import are plain text, so the first metric stays the main thing.
- **Language, palette, and light or dark** close the welcome screen, as in Settings. What is chosen there shows in
  Settings too. On a laptop the four palettes are two by two.
- **With one or two metrics** the Log is one narrow column in the middle, has no count of goals, and folds nothing by
  itself. “New metric” is right under the rows.
- **The count of goals by state** waits until something is logged.
- **“Tap when you did it. A day you don't tap counts as no.”** is under the first yes or no answered with one tap, on
  today's Log, until the day after its first tap. It isn't on a required one or one with two words of its own, where it
  wouldn't be true. The creator says the same behind an “i”.
- **A metric with no day to draw yet** has its icon alone, in the middle of its place.
- **An empty screen is a plain card** with one line and its button, not a warning: Stats with nothing logged (“Go to the
  Log”), the Timeline without events (“Add the first event”, which opens the form; no search and no filters until then),
  and the Log with every metric archived or deleted.
- **With every metric archived or deleted,** the Log says so, with “New metric” and the way to the archived ones, or to
  the deleted ones. It has no streak, pause or skip then. A list with nothing in use says so in one line.
- **There is no “before you started” message.** Any past day can be filled in, so no day is before the start.
- **A part of Stats without enough days is one line** that says what it needs: two months in the range, one more week,
  or a second metric. With “Next day” chosen, “How your metrics move together” stays, so there is a way back.

**R.5a, a month judged by its total** (ADR 0022)

- **Which ranges:** a calendar month, its days so far, or 28 days or more. The first week of a month is read as a week,
  because “This month” and “This week” can then be the same days. A first month, cut where the data starts, is a month.
- **A single day or week that wasn't reached is grey, “Not reached”,** as on the Log. Several of them, less than half
  met, are amber. So are the days and weeks of the main chart that were missed.
- **The words:** “Below the goal” and “Far below the goal”; for a limit, “Over the limit” and “Far over the limit”; for
  “stay between”, “every N days” and “none at all”, “Goal not met”.
- **A limit of 0 is amber at most.** There is no half of nothing, and one day over shouldn't be red.
- **Every period at its ideal** makes the range ideal too, as every period met makes it met.
- **A goal by month over several months** says how many it adds up: “105 of 100 km in 2 whole months”. The month still
  running is left out of that total.
- **A day that nobody was asked about** is said once: “2 days never answered”.
- **The days of a yes or no asked for each day** are the total, so they aren't said again as periods.
- **Too short to judge** (a metric that began 5 days before the month ended): “Not judged”, with no colour.

**R.5b, the range and the main chart**

*The range*

- **All seven ranges stay in view,** also on a phone, where they take two lines. `design.md` proposed a small menu for 3,
  6 and 12 months: a menu would hide the ones used most.
- **Pressing the chosen range again** comes back to the one still running, from any earlier one.
- **The change against the period before** compares the same days while a range still runs, also for 3, 6 and 12 months.
- **Two picked dates** move by their own length. Where the data starts, the last step is shorter.
- **“From an event”** goes up to today until the other end is picked too. Events on the same day are one choice.
- **One month of Months at a glance** opens as that month, with its arrows, and no longer as two dates.

*The line*

- **By week, the line is each week's own value,** not a 4-week average: it is what the goal judges, and what the sketch
  shows. By day an average is its 7-day line, from 10 days on.
- **Weeks and months at the edge of a range are whole ones.** A week cut by the 1st of the month was read by half its
  days. The week or month still running isn't on the line; reading it says “so far”.
- **Days with no value** leave a thin dashed line across the gap. A metric that keeps its last value (a weight) has one
  line, and its last value goes on as dots up to today.
- **“Stay between”** is a band behind the line, with no soft shape. **A goal by month** gives the line one colour, and
  each month a level bar, with its value and sign under it.
- **With two metrics by day,** what is done on days is drawn as its last 7 days, never as single days.
- **The words of the goal** are beside the lines on a laptop and on them on a phone.
- **An axis stops at the limits of what can be logged:** no “−1:00” under an hour outdoors.

*The calendar*

- **The days of another month in the first and last week** are there, fainter, so each week's total adds up. The days to
  come have their date and no mark.
- **A week has a sign only for a goal by day or by week.** A goal by month has it on the month. The week still running
  of a daily goal says “so far”, never good or bad.
- **An amount** has its number inside the dot. **The lowest level** is a tiny dot where it is what a blank day means;
  where it is an answer, it has its own ring.
- **“None at all”** shows the days without as full dots and each slip as a ring. The number over the chart is the days
  since the last slip.

*Reading*

- **“Open in the Log” shows once a day is held** by a press, a tap or the arrow keys: with only the mouse over the chart,
  the label would run away from it. Escape, a press outside or the same day again lets it go.
- **A day of a weekly goal** says how its week goes, never good or bad by itself.
- **A limit that was passed** says “Over the limit” here too, not “Not reached”.
- **The list of metrics** goes by category, each with its icon, the archived ones last. It is a real list of the browser
  drawn in our look, so its keys, typing a name to find it and what a screen reader says are the browser's own. Where a
  browser can't draw one (not the app's), it is the names alone. On a phone the second list goes under the first where
  the two names don't fit side by side.
- **In Spanish a slip is “desliz”** everywhere. It was “recaída”, which sounds like an illness.
- **A name of 60 letters** is cut with “…” only over an axis, where there is half the width.

**R.5c, the cards and the records**

*The front*

- **Three cards a row on a laptop, two on a phone.** In light as in dark, their icon has the category's colour and the
  ring the goal's.
- **The ring is the Log's own** while the range lies inside one period of the goal, with the Log's words. Over several
  periods it is what was reached of what was asked, and it closes only when the goal was met.
- **On a phone** the front leaves out what the change is against and the goal's own words: they are under the main chart.
  Screen readers still hear the first.
- **The change waits** until the period before is one the metric was there for, whole: 12 days against 3 would say
  nothing. A figure written whole (6,514 steps) has a whole change.
- **The streak of a yes or no** is only behind its card, no longer under the number.
- **The small drawing** is a shape, with nothing to point at: days are read on the main chart.

*Turning*

- **The back is as tall as the front,** so nothing around it moves: three records on a laptop, two on a phone, and one
  fewer where long words don't fit. The rest are behind “All 9”.
- **The first ones are** the best day, the worst day and the goal's streak. The worst day waits while it is as good as
  the best, as on the first day.
- **“All 9” widens the card at once:** two places of three on a laptop, the whole row on a phone, and the others close up
  round it. Its movement of 300 ms, with the neighbours moving, is left for the big movements (session 3).
- **“See more”** in place of “All 9” when every record is in sight already, for the year and the notes.
- **One year of records** can be chosen from the second year on. Before that it would say the same twice.
- **“How records are counted”** is on the opened card. It was the long note over the page.
- **A metric left out of the records** has nothing behind its card: a press sends it to the main chart.

*Without records yet, and the last cards*

- **It says what the first one needs:** a day logged, a day with it done, or a day with every required answer. The best
  week says how many days it still needs, on the opened card.
- **Logging is in “Your log”,** after the categories and before the archived metrics. Behind it is the longest run of
  days fully logged, then each year's own, “Best in 2026”.
- **The archived metrics** are together at the end under “Archived”, each with its word, and turn as the others do.
- **The old address of Records** opens Stats.

**The end of the session, speed**

- **Changing the chart's metric or grouping draws only the chart.** The cards, the months, the weekdays and the
  correlations stay as they are until the range, the log or the language changes.
- **A row's line on the Log is kept** until its own metric changes, so a tap works out one line and not all of them.

**S2.2, tests that don't disturb each other**

- **Every test file has its own modules.** The whole suite takes about 13% longer on this PC: 142 and 161 s, against 126
  and 139 s before.
- **A test may take 60 s before it counts as stuck** (it was 20): those that judge every goal take 8 s alone, and more
  than 20 with every core busy on this PC.
- **The linter still refuses a module mock,** now for another reason: it changes the module for everything the test
  loads, out of sight. A stand-in is passed as a parameter.

**S2.3, faults of the page and the window**

- **The name of a row is pressed on its own words and their space, and nothing else.** Its press area had a guessed
  height, which covered the bar of an open row from 641 px on. The menu opens under the line, which stays in sight.
- **A press during a card's turn** belongs to the button that will be in that place once it has turned. Away from any
  button it still turns the card back.
- **The app's window** opens as large as fits on the screen without the taskbar, up to 1280 × 860, and its smallest size
  shrinks with it. On a Full HD screen at 150% that is 1264 × 632.

**S2.4, faults of the look**

- **The question of the demo** (“Start your own log?”) is drawn as in `messages.jpg`, with its shorter words. “Export
  everything first” is now “Save a copy”: the same file. On a phone it is a box in the middle, not a whole screen.
- **The second of two metrics** has two shades in Green & amber, light: `#d4602a` for its line and `#b84d1e` for its words,
  because the first reads at 3.8:1 on a card. In the other looks one shade does both. The numbers of each axis have the
  colour of their line too.
- **The line under a row's name wraps,** and an open row keeps the room of a second line, so nothing moves as its numbers
  change.
- **The numbers in the calendar of dots** are written only when every one fits.
- **Fields changed only in dialogs** (the creator, History, Pause, Delete). Settings and Timeline are session 3.

**S2.5, a database of another version**

- **The screen has two titles,** for data from an earlier version and from a newer one. A demo, or an app with nothing in it,
  is made new without asking, as before: only the user's own data gets this screen.
- **The copy** holds every table the file has and every row, with its version number, in the same form as an export. This
  version refuses to import it, and the screen says so before it is saved.
- **The demo beside the old data** lives in memory: it offers no export, no import and no “Start my own”. The line at its
  top says its changes are lost, and “Leave the demo” goes back to the screen.
- **“Start from zero” asks twice.** The second question says whether a copy was saved, and offers it again. The look and the
  language stay; everything else goes in one step that finishes whole or changes nothing.

**S3a.2, faults of the look**

- **The bar** is drawn in two parts: the line under the browser's own control and the handle above it, so the goal is a
  line that crosses the bar and still goes behind the handle, as in `open-row.jpg`. The handle is 24 px and solid, with its
  ring; a finger still has 48 px.
- **The sign of a passed limit** (`circle-exclamation-point`) is the same when it is far past, in red and with “Far past
  the limit”. While its period is still running it stays “In progress”. “Stay between”, “none at all” and “every N days”
  are no limit, so “Goal not met” keeps its signs. In Months at a glance the legend shows it only with a limit among the
  goals. On the Log's “This week” the third count is still “not reached”, because it adds goals and limits together.
- **The demo is filled again** when the address asks for other days or other metrics. How many it has is read from what
  its first evening made; a metric deleted for good leaves the count short, so as many as were erased are allowed for, and
  a demo with changes in it is never filled again by mistake.

**S3a.3, the app's own lists and switches**

- **One part, `parts/Select.tsx`,** for the six lists: the metrics of Stats and of the pairs, “Comes after”, the category, the
  lists of the creator's sentences and the events of the dates. “Comes after” now shows the metrics by category, with their
  icons, as the lists of Stats do.
- **The check of the chosen one** is drawn with two sides of a box, because the browser's list takes no drawing there.
- **“New category…” has a plus,** and a list on a line of its own keeps its width whatever is chosen.
- **Ticks:** what is on or off is a switch, and its label presses it too. The weekdays of a goal are chips. The metrics of a
  list in Settings have the round tick of a yes or no, smaller, on a line of 44 px. The dots of a choice (“Reach”, “Stay
  under”…) stay the browser's, in the main colour: the rest of the creator is 3b.

**S3a.4, saving with “Done”: the logic**

- **Every answer is written at once, one at a time and in the order made,** the taps of “+1” with the rest. The wait of
  600 ms went with the saving of what is being typed.
- **What an open row shows and what is stored are two things.** Its ring and its line follow the number shown. The counts,
  the folding of a category and “Next: …” follow what is stored.
- **A change is another answer than the one the row opened with.** A number moved back to what is stored, or to the
  default it showed, is none, so closing it says nothing. An emptied number closed without “Done” says “7 h wasn't
  cleared in Sleep”, and with “Done” it is a Clear, with Undo.
- **“Recover”** gives way as “Next” does: a list that hides the metric goes to “All”, and a folded category opens. If the
  metric was archived or measures another way since, it says it can't and changes nothing.
- **Undo of “Clear” brings back the rows it took,** taps with their times, so the repository has `clearValue` and
  `undoClear`. It is refused, with why, once that day has another answer.
- **A “+1” taken back** needs no action of its own: the total stored with “Done” takes back the newest taps when what is left
  is that total, comparing their real amounts, and is a correction otherwise. `undoTap` went.
- **A press outside is a click,** so scrolling, Tab and a drag that starts in the row close nothing. The message bar and a
  failed save with its Retry don't count as outside. The rows tried in the creator close by their own button, their name or
  Esc, not by a press elsewhere in the dialog.
- **A category doesn't fold while the last answer in it offers “Next: …”,** so the button is there to press.
- **Ctrl+S is “Done”** from anywhere on the Log. In the creator's preview only from inside its row.

**S3a.5, an open row, “+1” and “Done”: the look**

- **The words of the goal are said once,** in the line under the name, which stays where it was. A typed amount keeps the
  slim bar of its goal in the box, without words. The question of the metric goes in the box, over the number.
- **Nothing in the top of the row moves as it opens.** On a phone “Close” is wider than what it replaces and the line can
  need one more row of text: that room is kept from the start while a number is open.
- **A typed amount keeps its outlined field between − and +,** and the total of a “+1” is a large number without one, as in
  the picture, with “by 1” between − and +. Both keep the usual values.
- **How full a level is** is its place among the levels in use that day, by their score, to the power of 1.3
  (`metrics/levels.ts`), and the circle fills by its height, like a glass (`components/glass.ts`). A retired level that the
  day was logged with keeps its place between its neighbours. The small drawing of the Log takes the same in S3a.7a.
- **With “none at all”,** every level above the first is drawn in amber in the row, whatever its colour elsewhere.
- **The quieter main button without a glow** is for every dialog and sheet. A main button on the page itself keeps its own
  until 3b, which draws those screens.

**S3a.6a, a day with nothing logged: the logic**

- **It is worked out from the form,** never copied into it: what was picked by hand, else what the answer and the goal
  start it at, else what the metric already had. So nothing changes an existing metric but its user, and what was picked
  comes back with the answer that offers it.
- **An existing metric changed to “none at all”** becomes required, unless another choice was picked in the same edit. One
  that had that goal already keeps its rule.
- **Under “Required” the other choice stays as it was,** except “Repeats the last value”, whose chart would go on joining
  the days. With “Required” taken away, the user picks again.
- **A week still asks for its days:** with “3 days a week”, a blank day isn't a day done, and a week with fewer than three
  is missed, as with any other metric that stays blank.
- **History says it in one line,** with the number a default counts as in the same words. When only the choice kept under
  “Required” differs, it says nothing.
- **The demo's Journal entry stays blank,** so the demo still shows every kind of day with nothing logged. Its days in a row
  now go over the days nothing was logged on: 8, where a “no” that nobody gave used to end them at 6. No other record of
  the demo changed.

**S3a.6b, a day with nothing logged: the look**

- **It is a part of its own** (`Options` in `parts/choices.tsx`): one of a few, each with its name in bold and a line of
  what it means, pressed anywhere in its box. The answers and the goals of screens 2 and 3 can take it in 3b.
- **When editing,** it stands after “What changes” and “Applies from”, and what the edit will do is said under it.
- **How many past days “Required” asks for** is a line under the choices, for a new metric that starts before today.
- **The rest of screen 4 is as it was.** A thin line parts them, as in the picture.

**S3a.7a, levels and “none at all”: the days**

- **The band is only in the main chart,** as before: a card's circles stand apart, as in the picture. It goes between the
  circles and never behind an empty one, where it looked like something in it.
- **Today, still to answer, is a ring in dashes** on the card of a week. It was a plain ring in the text's colour, which in
  Ink & mint is the very ring of an empty day.
- **On the card of a week a “no” stays a grey ring,** as in `corrections.jpg`, because there the small dot is a day still to
  come. In the calendars, and from a month on, it is the small dot.
- **A circle that is a week or a month** under “none at all” speaks as its days do: empty without a slip, and filled in amber
  by the share of its days that have one. Those of levels become columns in S3a.7b.
- **A lower level that was retired** isn't a slip, in the drawing as in the count.
- **When the goal “none at all” began or ended inside the range,** the legend has the levels and one line more for a slip.

**S3a.7b, levels: the columns**

- **Everything is read on the range's last day,** once for the whole drawing: whether the first level is “nothing”, and how
  strong each level is. A retired level is there only if a day of the range was logged with it, in its own place.
- **The tones go from 42% to the whole colour in equal steps,** whatever the number of levels. The first level, where it is
  something that happened, is an empty part with an outline, at the bottom.
- **In 6 months a column is 7 days high on every card,** so a week with two days says so beside another metric. By month the
  highest column fills the card.
- **A number is over a column only by month or year, only where the first level is “nothing”,** and only when they all fit.
  Elsewhere a column is every day logged, and the number would say how much was logged.
- **No goal line,** in the main chart either: a goal is about some of the levels and a column has them all. How the goal went
  is above it, as always.
- **A week or a month with nothing but the first level is a dot on the floor,** and what is under the chart names it.
- **What a column says** is its days and then each level's: “7 days”, “2 bad · 3 ok · 2 good”.
- **Two picked dates are circles up to 92 days,** columns by week up to 200, and by month from there on.
- **A week the range cuts is whole,** as the capsules of an amount are.

**S3a.8a, the year: the ranges**

- **An old address with “12 months” opens the year its last month is in,** with the metric and the grouping it had.
- **All, in a log that is in one year, has that year's frame:** January to December, and “So far” for an amount. Its days,
  its dates and its figures are those of All.
- **It goes by day up to 45 days,** as before. From the 46th on it is a year.
- **Where the main chart starts:** 3 and 6 months start with the metric, and so does All over several years. A year, and All
  inside one, always start in January.

**S3a.8b, the year: the cards**

- **What fills a month's circle is 34% of its colour,** the strength the shape under a line had, so its number reads in every
  palette. At the 42% of the columns it falls to 4.2:1 in dark Ink & mint.
- **A month before the metric began, one with nothing logged and one to come are the same circle,** faint and with no number.
  Under the mouse one that has passed says “Nothing logged”. A real 0 has its number and the outline in the main colour.
- **“None at all” has its slips as the number,** as Months at a glance does, and a 0 in an empty circle without one.
- **The averages under the letters show only where all twelve fit:** never on a phone, nor from 1,000 on, and in smaller
  words where they are long, such as “7 h 30”. All of them or none.
- **Every kind of drawing grows beside a taller card,** not only the dots: a line, the capsules, the columns and “So far”. The
  dots grow until their rows are as far apart as their columns; what is left goes above and below them alike.
- **Two long picked dates in one year have a circle for each month they touch,** with only the days inside them.
- **In a week the circles are larger from the start,** as wide as their column lets them.

**S3a.9, the year: the main chart, and the line with its legend**

- **Beside a month's number in the twelve calendars, a laptop keeps the goal's sign.** The picture has only the number, but
  the sign was there already. On a phone there is no room for it, and the name of the month says it to a screen reader.
- **The twelve have no weekday letters,** as in the picture, and the band that joins the days in a row stays.
- **A month before the metric began or still to come is only its name,** in a quiet colour, and its row closes up.
- **On a laptop the month's name is pressed, on a phone the whole month.** A day of it can be read on both: with the mouse or
  the keys, and on a phone with the slider.
- **A year framed from January to December is for more than 45 days.** In a metric's first 45, an average goes by day and
  fills the chart. After that it starts by week, also on a laptop.
- **The frame holds by day and by month too, and with two metrics.** The months are named, or all by their letter where one
  doesn't fit.
- **The ideal's dashes and the bar of a month's average have the same edge as the line,** and the bar is no longer see-through:
  over the shape both were at 1.6 to 1.9:1.
- **With two metrics there is no shape, so no edge:** the lines keep their glow.
- **The legend names the line in every range,** “Each day” too when there are too few days for an average.
- **With a goal by month in a year,** each month's figure and sign go under its name, and only the sign where the figure
  doesn't fit.
- **A week or a month with nothing logged was a 0 for the scale,** so the axis of a weight started at 0. Now it isn't.

**S3a.10a, two picked dates: the calculation**

- **Two dates that are another range are it in everything,** not only in the verdict: its drawings, its arrows, its name
  and its button in the bar. By the days it shows, so 1 to 27 December on 27 December is this month.
- **What is asked has the metric's decimals and at least one:** 12.9 h, 7.7 cups. What was reached is rounded the same way
  before comparing, and a number under the smallest one shown is no number, as with 0 days.
- **An average over two dates takes every day in them,** also for a goal by month, whose broken months were left out before.
- **A goal that changed kind or direction inside the dates is judged from that change,** as in any range.
- **A month still running that already passed its limit** isn't “past the limit” in two dates until it ends, by the second
  fair rule. In Month it is, as before.

**S3a.10b, two picked dates: the words**

- **They say the total and the ideal for that many days,** “18.5 of 12.9 h · ideal 20.6 h”, and no longer how many weeks were
  met: the dates cut weeks, and a week is judged with its days outside them. An average, and a goal too small for a
  number, still say it.
- **When a rule decides, it is said:** “every week was met”, “every week reached the ideal”, or “no week was missed” before
  “not judged yet”. The last one only when there is a week to say it of.
- **The average is always of a day** for two dates, also for a goal by week. A month keeps saying it by week.

**S3a.11, Months at a glance**

- **Under the name of the metric, the goal's days:** “Mon, Wed, Fri” and “every 14 days”, in place of “of its days”.
- **“2 times” is for any answer with a goal every N days,** an amount or a rating too: the days that reached it. Its total or
  its average stays in the label. A day paused isn't one, as in the goal itself.
- **A month under another goal keeps its own number.** With a goal for each day before the set weekdays, that month says
  “13 of 30”; with none, its share of days.
- **Before any day asked for, a month still running has no number,** not “0 of 0”.

**S3a.12, the “i”**

- **Only what is drawn is explained.** A sentence that would be false for the drawing is left out: gaps, where a blank day
  keeps the last value; “where they cross”, with no line to cross. With nothing drawn there is no button.
- **Five sentences are new,** for drawings `explanations.md` had no words for, and are in it now: “The line joins the value of
  each day” (fewer than ten days), “The dots are what all those days ask for” (two picked dates), “Each column is a year”,
  “More dots together are more days like that” and “The short line is the average of each group”.
- **One sentence went:** the band of levels by day. No band is drawn there, and with “none at all” it has its own words.
- **With the grid of all pairs open,** its explanation goes beside the pair's, under “How to read this chart”.
- **The panel moves beside its button** where it doesn't fit under it, and scrolls inside in a window too low for it.
- **The examples are on the developers' page** (`/parts.html`), all of them, where the contrast is read in the 8 looks.

**S3a.13, the end**

- **The slim bar of a goal, in an open row of a typed amount, is carved in** as the line of a bar is. In light the sunken box is
  almost the colour of its empty part, so nobody saw where it ended.
- **The changelog has both sessions,** the second one too, which it had missed, and no longer names “12 months”.
- **A range is split into its weeks or months once** and kept for every card (the last 40 kept), which is what made “Year” slow
  with many metrics.
- **The README's pictures** are taken as in session 2: the demo with some of an evening's answers given, the Log and the
  Timeline in light, the rest in dark.

**What session 3a makes untrue**

Decisions of sessions 1 and 2 below that changed on 26 December 2026. Each stops being true in the step named here.

- An open row saves only with “Done”; it no longer saves as it changes, and pressing the ring no longer saves first (S3a.4).
- The check or the cross at the end of an open row is “Close” with an arrow up, and Undo +1 goes (S3a.4).
- A small amount is as high as its value, not a whole circle (S3a.2).
- A limit that was passed has a sign of its own, not an arrow down or a dash (S3a.2).
- Under “none at all” a clean day is an empty ring and a slip fills (S3a.7a).
- “12 months” goes, and a dot per week for a year with it (S3a.8a, S3a.8b).
- Two picked dates add up every day in them (S3a.10a).

**S2.6a, answering on the Log: ratings and amounts**

- **The mark under a bar** is drawn only when the goal is on the value itself: each day's, an average, or the days that
  reach it. “Stay between” has two. A total, “none at all”, “every N days”, a goal off the bar and a day the goal doesn't
  ask for have none. The number at an end gives way where the goal's words reach it.
- **A typed amount says how its goal goes with the row's own line,** which moves under the slim bar while the row is open,
  so the closed and the open row never say two things. A limit's bar fills with what is used; “stay between” is a point
  along its zone.
- **The metric's hint takes the line's place** under the name in that row. A +1 metric keeps the end of its row as it is,
  so its hint and Clear are inside the panel.
- **“Done” only closes,** since everything was saved as it changed. With a default or a kept last value it keeps it for the
  day, as the check did. In dark its colour goes from 90% to 76%, not 72%, to keep its words at 4.5:1 while it is pointed at.
- **A bar's number shows a dash** before it is touched, and nothing is stored.
- **The outline of the number's field** is stronger inside an open row: over the panel's light it fell under 3:1.

**S2.6b, answering on the Log: levels and two words**

- **A level's circle** fills by its place among the levels of that day, from empty for the first to full for the last, so
  two of them never look alike whatever their scores. A retired level the day was logged with keeps its tile, crossed out,
  with “No longer offered” as its hint.
- **The two words keep the order of the closed row,** yes and then no, so nothing changes place when it opens. The picture
  has them the other way round.
- **A limit of days** (“at most 2 days a week”) has a full and an empty circle too: a check would celebrate what it limits.
  With “none at all” and no icon of the metric's own, the slip's tile has a full circle.
- **The check or the cross at the end of the row stays:** it keeps a default for the day, or closes with nothing chosen.
- **The chosen tile and the chosen quick value** have a stronger tint than the first idea, 22% in light and 26% in dark, as
  in the picture. Its hint is in the text's colour, because grey fell under 4.5:1 there.
- **Three levels always share a line** where they fit, even on a phone.

**S2.7, the Log's small drawings, and yes or no in Stats**

- **Levels and the Logging card use the same dots** as a yes or no, in every range. By the week or the month, a level's dot
  counts the days above the first level, which is the card's own number.
- **All is a dot per month,** except in a log's first 45 days, when it is a week or a calendar: one dot for all of it would
  say nothing. Two picked dates follow their length: up to 45 days, up to 200, one year, or more.
- **A dot that is a week or a month** is as large as the share of its days that were done. Its tone has the clear step only
  where the goal is of days in that same week or month; otherwise it goes from pale to strong with the share.
- **Under “none at all”** a clean week or month is a full dot, and one with a slip is a ring in the limit's colour. A slip
  of one day has something inside the ring too, so its colour is never its only sign.
- **This week** shows today as a ring in the text's colour until it is answered, and the days to come as faint dots. A day
  with no value has nothing, and a no is an empty ring.
- **A week the year cuts** goes to the month its own days are in, first in January or last in December.
- **On a phone** the dots have sizes of their own, about half as wide but never half as tall. A name of a month is a letter,
  every other weekday has its letter, and a year is “’26”. In the smallest dots a level is a larger or a smaller dot, not
  a ring.
- **The Log's small drawings with an amount** go from 0 to the most of the last 90 days. A curve goes from the lowest to the
  highest of them, and 90 days with one value are a level line in the middle.
- **The low tone of Green & amber in light** is `#5b9672`, a little darker than the table's: that one was 2.98:1 on the page.

**S2.8a, amounts: the calculation**

- **What is asked is worked out in one place,** `metrics/total.ts`, for a range still running too: the days to come ask like
  the others, a pause already planned takes its days off, and a day left blank asks for nothing. In a range that is over it
  is exactly the number the app compares with, checked on random goals and days.
- **A chart has one scale,** the one of the goal in force at the end of its range. With a goal for each day, or an average
  by week, every weekly capsule is a day's average; otherwise it is what the week adds up to.
- **An amount asked for on set weekdays** has its line on those days alone. Its weeks and months add everything up, with
  no line.
- **“Stay between”** is strong from the lower of its two numbers up. The band says the rest.
- **A capsule with no line beside others that have one** stays pale, so it never looks like a goal reached. A month broken
  by a pause is strong when the app says it was met.
- **A yes or no by month** has what that month asks, 12 days for “3 days a week”, and its line goes where the app says
  something else.
- **All starts by day in a log's first 45 days,** and by month after that.

**S2.8b, amounts: the cards**

- **The words of the capsules' line are in the title** (“Each day · limit 2 a day”) in every range, not beside the chart as
  in the week's picture. They never touch a capsule, and the capsules have the whole width. The words of “So far” are over
  its line at the start, or in the title when the goal is met at once or the words are long.
- **What is left, or when it was met,** is at the end of the title of “So far”: “3 left for 7 days”, “met on 18 Dec”, “limit
  passed in December”. Today is one of the days left until it is answered, and paused days aren't.
- **On a phone a card has the capsules alone.** Beside a second box, a day of a month would be 2.5 px, under the 3 px a
  capsule needs. The main chart has both.
- **Where the months don't fit at 3 px** (about five years on a laptop, under three on a phone) a capsule is a year.
- **A small amount is a whole circle,** which never touches a line that the amount hasn't reached.
- **The label** of a day in “So far” has the total up to that day. The label of a month says in a few words how its goal went.
  A metric with no unit says “62 times”.
- **A line grows into the room of a taller card** in its row, up to 96 px, or 64 on a phone.

**S2.8c, amounts: the main chart**

- **The words of the lines** are beside them on a laptop, and in each picture’s title where the chart is narrower than 480 px
  or they would take a third of it.
- **A week the month cuts** says its whole total, the days of the other month too, with its bracket open on that side. Where
  the weeks have no room, the months’ totals take their place. By week, a goal by month has its months’ totals.
- **“None at all” by week or month:** the capsules count the slips, and a 0 is a clean week.
- **Where the chart starts:** 3, 6 and 12 months and All start with the metric; a week, a month, a year and two picked dates
  keep their whole frame. “So far” starts on the metric’s first day. All goes day by day in a metric’s first 45 days.
- **At most 62, 125 or 186 capsules,** by the width of the window (up to 640 px, up to 999, wider): that is what keeps them at
  3 px or more. When even the months don’t fit, the chart goes by year, and the bar says “Year”.
- **The label never covers its mark in any chart,** the line and the dots too. It says a week by its month, with its dates,
  and so does the table, which has a “So far” column.
- **The number over each capsule** is there up to 14 capsules, if every one fits.
- **A paused or skipped day** has no mark, as a day with no value: the label says which it is.
- **The legend explains the pale and the strong** only where the capsules themselves are judged. In a month with a goal by
  week, a strong day is only a larger one.
- **Two end-to-end tests that failed now and then** (they did on `main` too) no longer do: whole pixels in the cards that
  turn, and a “Pause everything…” looked for while the Log was still closing. Both fixes went in with S2.8b.

**S2.9, Months at a glance**

- **One unit for a whole row,** the one its goal has at the end of the year, so its months compare. A month measured another
  way keeps its own figure, and its unit if it is another one.
- **“None at all” shows how many slips there were,** and one slip that the app forgives keeps its ✓.
- **Two decimals for an average, one for the rest,** as on the cards. From 100,000 on a number is shortened (“1.23m”), and the
  label has all of it.
- **The sign goes over the number** where there is no room beside it: on a phone, on a narrow window, and in any row with a
  long number, such as “3 h 25”.
- **The colour of the water** is the metric’s own when it has one, else its category’s, as in every chart.
- **It opens with the log’s second month.** Until then it is one line that says on which day. A month alone has nothing to be
  compared with.
- **The arrows are there only with more than one year of days.** The months before the first day and those to come are quiet
  boxes that can’t be pressed.
- **No headings by category:** the two groups are with a goal and without. Archived metrics keep their place and their mark.
- **The card’s “a week” starts on the first day of a month.** It needed 14 days, so a month on its third day would say “a
  day” on the card and “a week” in its cell. A goal for a day’s average, judged by week, says “a day” in both.
- **The label says how many whole weeks a goal by week was judged on,** and that a limit’s weeks are rounded up: “30 h, at most
  50 h in 5 weeks, rounded up”.
- **A row is worked out when it is about to be seen.** With 200 metrics a year is 2,400 cells.
- **An incomplete month in light** has white dashes on a cell with a goal, as in dark, and grey ones on the water.

**S2.10, By weekday**

- **A heading over the last two parts, “Your patterns”,** as in the working sketch, with their one range: 3 months, 6 months
  or All. It isn’t kept in the address, and it starts at All each time the app opens. Both parts are worked out after the top
  of the page shows.
- **The grid of all pairs is drawn when you open it.** It was drawn hidden, and with 200 metrics it is 20,000 squares, which
  held up the page. With 200 metrics Stats now opens in 2.2 s instead of 3.3 s, and a new range takes 0.3 s instead of 1.2 s.
- **It opens on the metric with the clearest habit,** so the first sentence says something. Once you pick one, it stays.
- **The sentences are the same for every metric,** because the app can’t know the verb of a metric you make: “You said yes to
  Exercise on…”, “Water was 2.3 L or more on…”, “You went without Alcohol on…”, “There was some German study on…”.
- **A goal for each day is today’s goal, for every day of the range,** also before it was set. It is one rule for the seven
  days and the sentence says it. It isn’t a result, so it can differ from “goal met”, which judges each day by the goal it had.
- **The lists say what a chance is of** when it isn’t “done”: “without it: less often on Sundays”.
- **The exact chance has to be small too.** 3.5 and 2.6 are standard errors, and with something rare two or three days by
  chance go that far: 23 rare habits gave a false “clear habit” in 11% of the runs. So the exact chance of so many days must
  also be as small as those two marks mean. With it, it is about 2% in every case tried. No new number: it is the same two
  marks, checked in another way.
- **The bright bar** is the weekday of the habit, which can be a low one, and the highest when there is none.
- **An average’s bars don’t start at zero,** but a fifth under the lowest weekday, as in the sketch; from zero, 7 and 8 hours of
  sleep look the same. The line under them says where they start. A total starts at zero, and below zero it hangs.
- **“Compare every metric” follows the switch:** the average, which is the grid of before, or the chance. A name shows that
  metric in the bars, as in the sketch, and a button beside it opens it in the main chart, which is what the name did.
- **The notes over the old grid are gone** (“has been highest on Mondays”): the sentence, the habits and the bars say it, with
  a stricter mark.
- **The lists leave archived metrics out;** the bars and the grid have them, with their mark.

**S2.11a, How your metrics move together: the links**

- **A sentence for any two metrics.** “More Sleep, more Energy”, “Days with Exercise: less Stress”, “More Coffee, Exercise less
  often”. The app can’t know the verb of a metric you make, so a yes or no is “Days with…”. A yes or no with two words of your
  own and no goal is said by its word: “Days with “Office”: more Stress”.
- **“Higher” and “lower” only for a state,** an average in kg, lb, cm, bpm, %, °C, °F or mmHg: “Higher Weight”. Everything else is
  more or less, steps too.
- **The order of a link:** a yes or no goes first, because it makes two kinds of day. Among the links of one metric, that
  metric goes second: they say what goes with it. The next day, the day before goes first.
- **The links of one metric show them all, up to six,** also when they are in its own category. The limit of two per category
  is for the list of all the metrics.
- **Four marks and a word say how strong it is.** One that could be chance, or with fewer than 14 days, says it under its sentence.
  “Same category” is gone from the list, as in the working sketch.
- **The same metric twice** says so on the same day. The next day it is a pair like any other: whether one day goes with the
  day after.
- **The grid of all pairs stays, folded, under everything,** because `design.md` still has it to draw.
- **A new icon,** `arrow-left-right`, for swapping the two metrics.

**S2.11b, How your metrics move together: the chosen pair**

- **The order is yours.** The first metric makes the two groups and is the one across; the second is what is averaged. The
  button between them turns it round. Before, a yes or no was put first by itself.
- **The two groups are split at the median, as before,** so they can be uneven: sleep comes in half hours, and many days have
  the same. Each is named by what it holds: “Days with 8 h or more of Sleep”, “Days with less Sleep”. A total that is often
  0 is “Days with Coffee” and “Days without Coffee”.
- **The second metric is an average, or a share of its days** for a yes or no (“37% with Exercise”). For levels, the share at
  the level that splits your days nearest to half or above, because levels have no average.
- **The difference is worked out from the two numbers as you read them,** so it always adds up. When the two groups go against
  the link, one line says that a few unusual days may be behind it.
- **With no clear link the page says so:** “No clear link between Alcohol and Energy”, and in the box “Nothing reliable yet”.
  The numbers stay.
- **“Average”:** a column for each answer of a yes or no, of levels and of a rating of up to 7 values; along a number, 2 to 5
  groups of days, each of a fifth of them and of about 4 days or more. The box or the band holds the middle half of the
  group’s days. With fewer than 7 days a group is pale and says “too few to trust yet”.
- **“Each day”:** a dot for each day. Days with the same two numbers stand side by side, so none hides another.
- **“Over time”:** averages of the last 7 days, up to 90 places, or one every 6 px on a phone. A metric logged too seldom for
  them, as a weight, is its own days joined, and the sentence says it.
- **“What it could mean” is folded.** The checks for a drift and for weekends, how many days there are and “never proof of a
  cause” are always in view.
- **“Open both in the main chart” keeps the range that is there.** With the same metric twice there is no button.
- **The old drawing is gone:** the dial of the correlation, the table of two by two, the cloud of dots and its floating label.

**S2.12, The end**

- **The README's pictures show both looks:** the Log and the Timeline in light; Stats, the links and Settings in dark. They are
  the demo with some of today's answers given, without the line that says it is the demo.
- **A card of Stats out of view isn't laid out.** With 200 metrics, opening Stats had become a quarter slower than before the
  session. Now the browser leaves the cards nobody sees for later, and it is faster than before. Until a card is seen its
  height is a guess, so the scroll bar can move a little the first time you go down.
- **A jump goes the rest of the way.** “Explain this pair” passes over those cards, which grow as they are drawn. When the page
  stops, it goes on to the pair, unless you have touched anything by then. Once there it is over: a later scroll is
  never taken back.

**S3b.1, the design of session 3b**

What the plan round of 27 December settled, beside what is in `design.md`:

- **Two new icons,** from the same release of Lucide: `layout-list` for “Metrics and categories” and “Put its metrics in
  order”, and `crosshair` for the line of a metric's goal on the card that edits. `goal` was left out because it draws a
  flag, and flags are for Year goals.
- **“Put its metrics in order”** opens today's Settings on that category until S3b.11 gives it a screen.
- **The month in numbers** of a month still running compares with the same days of the month before, closed and opened.
- **A pause still starts today or on a past day.** Only its last day can be to come.
- **A line of Settings with nothing in it stays,** and says “None”.

**S3b.2, the menus**

- **A menu is out of the page as soon as it closes.** Before, it folded for about a quarter of a second, and in that time it
  took the press meant for the row under it. So it opens with a movement and closes without one. The same for a press on
  any other part that folds (the table under the chart, the grid of all pairs): while it folds, it can't be pressed.
- **The “⋯” is for the mouse.** With the keyboard or a screen reader, the name of a closed row already opens the menu, so the
  “⋯” beside it isn't a second stop. On an open row, and on a category folded to one line, it is the only way in, so
  everyone reaches it, but not with a finger: there you close the row or unfold the category first.
- **A choice from an open row's menu closes the row first,** as pressing anything else does. What you had typed isn't stored,
  and the message offers “Recover”.
- **A menu opened upwards** is over the row, not over its name. In a small window it scrolled inside, which was wrong:
  S3b.16 changed it.
- **“Delete…” has its three dots** also when nothing is logged, where it deletes at once with Undo, as before.
- **A category's menu counts its metrics in use,** also when a list hides some of them.
- **“New metric here” in “Other”** makes a metric with no category, a template's too.
- **In a window as narrow as a phone, with a mouse,** the “⋯” is over the end of the words while the top of the row is
  pointed at, on an open row too. A place of its own there made a long name wrap as its row opened.
- **After a save, the focus goes to the metric's row only if you haven't pressed anything meanwhile.** It could come late and
  close a menu just opened.

**S3b.3, four corrections in Stats**

- **A slip says how many, with “!”.** The words of a “none at all” goal on a card are its own number: “! 2 slips”. The line
  above keeps the days since the last one and the best run. A range that is over says “2 slips” and “! Goal not met”.
- **“Stay between” that wasn't met has “−”,** with “Goal not met”: several weeks can miss it on both sides. “Every N days”
  keeps “↓”, because there something is missing.
- **The number and what it is compared with get the same decimals:** “2.03 of 2”, “4.96 of 5 h”. A time has none, so it goes
  to the whole minute on its own side of the goal: 8 h 00 min is never said of a night that fell short of 8 h.
- **A number that already said something else isn't touched.** Only the ones that would read as the goal change.
- **In a week, the words beside the capsules say only what is left.** The day the goal was met is said beside “So far”, and a
  week doesn't have one.
- **The twelve circles take six columns or four,** whichever makes them larger in the room of that card. On a phone they are
  always four.

**S3b.4, the calendar**

- **Each day is 44 px high,** not the picture's 42, so a finger never presses the one beside it.
- **On a phone it always keeps the room of six weeks,** so its arrows stay under the finger from month to month. It has no
  title and no “✕”: a press outside, Esc or a day closes it.
- **The days of the month before** are pale and can't be pressed. After the last day there is nothing.
- **In a low window** it opens at the side of its button, and never over it.
- **What was typed and can't be read stays in its box,** with the reason under it, and the form doesn't save until it is put
  right. Before, the browser emptied it.
- **Both languages are read everywhere:** “22 dic” with the page in English too. The day always comes first. With a month in
  words, “December 22” is read as well, because it can't be anything else.
- **Two figures for a year** are 20xx, or 19xx where that day can't be chosen yet. 29 February with no year is the last one
  there was.
- **A date outside what can be chosen says which one can:** “Choose today or a day before it.” or “The first day you can
  choose is 3 Oct 2026.”
- **The dots are the days that “Days to fill in” has,** the ones with nothing logged at all too: they read the same function.
  The words under them are “Something still to fill in”.

**S3b.5, two dates in Stats**

- **The box in the main colour is the one the next press gives.** Pressing a box chooses which one that is, so one date can
  be put right without the other.
- **After a “From”, pressed or typed, the next press is the “To”.** Only a “To” typed first is kept when a day before it is
  pressed: it was given for that.
- **A “To” typed before the “From” stays in its box, with the reason.** It is read again once a new “From” makes it good.
- **An event is like its day.** After a “From” of any kind the row says “To an event”, and one later than it is the “To”.
  With no “From”, it gives the “From”, and the “To” is today.
- **“More” shows all the events in the calendar's place,** so the window keeps its size.
- **The months on screen are those of the date just given,** and never one with no day to choose.
- **Under 700 px there is one month,** with the button at the foot of the window.
- **The same dates as before change nothing,** and add nothing to the address.
- **An address with its two dates the other way round** still opens on those days, as before.

**S3b.6, the app's own questions**

- **The browser's Back, with a sheet, the creator or a question open, is its Esc.** It closes that one and the page stays. A
  phone does it that way by itself.
- **Esc pressed several times in a row closed the creator without asking,** from the third time on, and what was typed was
  lost: the browser does that by itself. Now the app takes the key first, and asks each time.
- **Leaving the Log with a save that failed still asks nothing,** because nothing is lost: the answer waits there with Retry.
  Only another day asks, because it would lose it.
- **A new day that begins behind a question waits for the answer.** “Delete this day” then deletes the day it named, and the
  new one opens.
- **The second press of a double one never answers** the question that the first one opened.
- **A message with Undo doesn't run out** while a question is open over it.
- **While the creator is saving, nothing closes it:** “Discard” over a save already on its way would say something untrue.
- **“Start my own” and “Start from zero”** are the same sheet, with the copy to save first inside it.
- **Each question says what is lost** under its title, and the ones that can't be undone say so.

**S3b.7, the creator: the frame, Name and Answer**

- **The window keeps one size from step to step,** 560 by 840 px or what the screen has, so “Back” and the main button never
  move. The list of templates scrolls inside it.
- **On Name with nothing typed there is no main button,** as in the picture: only what to do. Enter there says that a name is
  missing.
- **What is already yours comes before the templates,** and its card says what the press does: “Open it”, “Archived: use it
  again”, “Deleted: restore it”.
- **A template's icon has the colour of its group:** your own category's if you have one, else blue, violet, green and
  orange.
- **A rating's range is in view in words,** “From 0 to 10, in steps of 0.25”, because its numbers are behind “Limits and
  step”.
- **“Limits and step” can't be closed while something in it is wrong,** and it doesn't close by itself once it is right.
- **The row to try starts closed,** as on the Log. If it is open and the answer changes, the new one is open too. While what
  is typed doesn't make a metric yet, it shows that answer as it starts.
- **With no goal and no icon, the row to try has only the name,** as on the Log, and not “No goal yet” as in the picture.
- **“How you log it” is two buttons:** “Type the number” and “+1 button”. History uses the same words now, and “Yes or no”
  is written the same way everywhere.
- **The hints under Unit and Levels are shorter.** The examples of a unit are inside its box.
- **A new kind of button, outlined:** the way back beside a main button.
- **The editor keeps its old order inside the new frame** until S3b.9b. Nothing stops working.

**S3b.8a, the creator: the goal's form**

- **What each box holds is kept for what it means:** an amount a day, an amount a week, a month or a year, a number of
  days a week or a month, and an ideal with its card, since it is beyond the goal in its direction. A new meaning starts
  empty (3, for a number of days), and going back finds what was typed. Before, a change of meaning deleted it.
- **The period and “or more” or “or less” come back too.** A year is no period for a number of days: it shows a week, and
  the year waits.
- **Another answer finds the goal it was left with.** An answer that can't have the goal has none, as before.
- **“A day counts with…” starts as the good days for “Get to”, and as the bad ones for “Stay under”,** by which way is good
  when the user chose it: “at least 4 days with 1 or less” and “at most 2 days with 3 or more” for a coffee. Until then,
  “or more”.
- **A metric that says neither way is good keeps saying it** when its goal goes away and back.
- **A goal only a file can bring** (a range in total, on average or by days; an ideal beside a yes; one that is no level's
  place) stays exactly as it came, on a new range of its rating too, until a card is chosen.
- **A goal on a level that isn't offered any more stays on it** while something else changes. Before, any change moved it
  to the second level.
- **The tests' goals come from the model's rows** (`testing/goals.ts`), for the ring, Stats and the Log too: about 3,000,
  as many as before. The 1,202 goals the creator of session 3a could make are kept as data
  (`testing/goals-session-3a.json`), and each is made again choice by choice.

**S3b.8b, the creator: the goal's look**

- **“How it will look on your Log” is the Log's own ring and line,** not a drawing of them: any change there shows here
  too. The day is a made-up Thursday, in the middle of its week, month and year, with the goal going well: “2 of 4 days,
  going well”. A goal every N days is around today, because its line says a date.
- **It takes the place of the example each kind of goal had.** While something is missing it says so: “Fill in what's missing
  to see it”.
- **A yes or no starts at “Some days a week or month”** when “Get to” is chosen, with every day, set weekdays and every N days
  in the same list.
- **On a phone the cards are only their names,** as in the picture, and “How it is counted” isn't written over its buttons
  (a screen reader still says it). Where a name wouldn't fit whole, the cards go one under the other.
- **“or more” and “or less” go to the next line** on a phone when the sentence is long: a list is as wide as its words.

**S3b.9a, the creator: Save**

- **The preview of a new metric with a goal is on the made-up day of the step Goal,** still to answer, as in the picture: “2 of
  4 days, going well”. Answering it there moves the ring, and stores nothing. The metric really starts today.
- **The eight icons:** the chosen one, those *called* what the name says, those whose other words say it, then the list's own
  order. A word of three letters or fewer has to be one of the icon's words as it is, so “de” or “the” finds nothing.
- **They don't move while you try them.** One chosen from all of them comes first when they close. “No icon” is the first of
  all of them.
- **“Fix on screen 2” is now “Fix in “Answer””.** What is in the way of saving is in a card at the end, “Before saving”.
- **“Which way is good” and “Sums up as” are buttons side by side,** like every short choice.
- **The step's heading is “Preview”** (es: “Así quedará”), and the switch of a card is at the end of its line, in the step
  Goal too.

**S3b.9b, the card that edits**

- **On top, the metric's row as it is on the Log today,** with its ring, its line and one line of Stats. It follows what is
  changed before it is saved.
- **Back and Esc in a part go to the card,** with the focus on its line, and nothing is lost. On the card, Esc, “✕”, outside
  and “Discard” close it, and ask first when something changed. Something typed back as it was isn't a change.
- **A rating's new range changes two lines,** Answer and Goal, because the same goal is proposed on it. The button counts
  both.
- **While one line has a mistake, the others still say their before and after.** What the edit will do waits until it is
  right. “Save” opens the part with the mistake, on its field.
- **“More” says only what is set:** Important, what it comes after and its first day.
- **Name has a part of its own with one box.** Colour is beside the category and the icon, and not under “More”.
- **“From another day” starts at yesterday.** It isn't offered on a metric that began today.
- **“The past too” is only for a goal,** as before. Without one past result that changes, it says so, and can still be
  chosen.
- **History is at the end of the card too,** and asks about changes not saved, like Archive and Delete.
- **An archived metric has only History there:** it is brought back, or deleted, where it is listed.
- **A new icon of the interface, `crosshair`,** for the line “Goal”: `target` is one of the icons of a metric.

**S3b.10, Timeline**

- **The form is a panel from 1000 px wide,** where the Log has its two columns, and a sheet below that. The events beside the
  panel can still be read and used. If the window changes size, what is typed goes with it.
- **The browser's Back doesn't close the panel,** which stands over nothing. What is typed stays while another section is
  open, and reloading or closing the page asks first. “Edit” on another event, and deleting the one being changed, ask too.
- **The three figures of a month are Stats' own,** with its arrows and words, and an archived metric comes after the ones in
  use. The arrow is grey: up isn't good for every metric.
- **A month with nothing before it to compare with shows its figures alone.** If the data starts in the middle of the month
  before, there is no change either, and the table says which days it has.
- **“See that month in Stats” isn't offered** for a month that ended before the first day with data.
- **The headings of the years are gone:** each month's title says its year.
- **On a phone the count while filtering has a line of its own, kept for it,** so the events don't move when it shows.
- **An event saved while the search or the tags hide it** says so in the message, with “Show all”.
- **The six tags are in every log.** Until now only the demo had them: a log of your own had none to choose, and no way to
  make one. They are always offered, and each gets its row the first time an event uses it. The schema is the same.
- **The search is closed at first.** Closing it clears it, so nothing is hidden by a search out of view.
- **An old event with only text shows its text,** and its menu is called by its day.

**S3b.11a, Settings: the first page and its screens**

- **From 1000 px wide the first page has two columns:** how the app looks, and beside it the lines. A screen is one column.
- **On a phone the text of the rules wins over the picture:** Paused, Export and Import have a line each, and the language is
  in view.
- **A palette is shown in its two light colours in both modes,** as in the picture. The larger previews of the welcome
  screen stay there, with a line about each palette.
- **“Match system” is now “System”,** for the mode and for the language.
- **The sizes of the text are drawn, “A” with less and more,** and a screen reader says “Small”, “Normal” and “Large”.
- **Settings is where it was left** when you come back from another section. Pressed again on one of its screens, it goes to
  its first page.
- **The metrics in use are counted, and the categories you made:** “Other” counts only with a metric in it.
- **The next one to be erased:** with several days, the line of Deleted says only the first.
- **Every address of before still works:** `#setting-archived` and the others open the screen of the same name.

**S3b.11b, Settings: its lists**

- **A category's name and colour, and a list, are sheets now.** Closed with something typed, they ask first, as every form
  does. So nothing half written waits behind another screen any more.
- **A metric's row says its goal, not how it is answered,** as in the picture. That is on the card that edits it.
- **The search looks at the names of metrics and of categories.** A category found by its own name shows whole. While there is
  something in the search nothing can be put in order, because some rows are out of view.
- **Move up and Move down** are only in the menu while the row can go there. After a move the focus is on the same “⋯”, and a
  screen reader hears the new place.
- **A list's metrics have a handle that also takes the arrow keys,** and Home and End. With one chosen there is no handle.
- **A list no longer shows its metrics by category in its sheet:** the chosen ones are first, in their order, then the others in
  the order of the Log.
- **“Unarchive” is now “Use again”,** in Spanish “Recuperar”, with how many days are logged and up to when.
- **An empty category doesn't offer “Pause its metrics…”:** there is nothing in it to pause.
- **A fault from before:** with a metric deleted, editing one of its lists and then restoring it could bring it back one place off.
  Now it comes back after the same metric.
- **The line of 1.5 px** is also under a category's name on the Log and under the title of a menu.

**S3b.12, History, deleting and pausing**

- **An entry of History says what changed in its title** (“Higher goal”, “Changed category”, “3 changes”), not only that it was
  edited. Its date keeps the hour and the year, so two changes of one day can be told apart.
- **Undo opens a second page of the same sheet.** Esc, the browser's Back and the arrow go back to the list, on the same
  Undo; ✕ closes everything. The creator's own steps already did the same.
- **The delete's sheet has no “Cancel”,** as in the picture: ✕, Esc and Back leave it, and nothing is deleted.
- **Its title says “the category”** for a category, because a metric can have the same name.
- **The name typed** has to have the same capitals and accents. Spaces at its ends, or several in a row, don't count: a name is
  shown with one space, so nobody could see them.
- **A pause opens on “A week”,** as in the picture. Before, it opened with no end.
- **“Today” is always today.** The other three start on the day in “From”, and change “To” when it changes. A date picked in
  “To” leaves the four of them off.
- **A pause that is over already** says so, instead of a day it comes back that has passed.

**S3b.13, Movement**

- **View Transitions are gone.** While one runs, the browser gives no press to what it moves, whatever the page says (tried in
  Edge), so a press on a section that slides in was lost. The page itself moves now, with the browser's own animations and no
  library: what comes in is drawn and works from its first frame. `design.md` is corrected.
- **What comes in starts at 30%,** so no frame is an empty page. What is left behind isn't drawn going out: with one page
  instead of two pictures, only the new one moves.
- **Another palette, mode or text size shows at once,** with a short fade of what is on it. The background changes with no fade.
- **The ring's length isn't a transform.** An arc can only grow by its length, so the ring of a row draws itself again for
  0.9 s. Only on the Log and on the creator's “Try it”, only where something changed, and not as the day opens. The cards of
  Stats show another range at once.
- **What has gone is a picture** for 220 ms: it takes no press and screen readers don't read it.
- **A row that is dragged follows the pointer** up and down, never past the first or the last place it can go. Its place stays
  empty until it is dropped. It covers the line that shows where it lands, so the line ends in a dot on each side of it.
- **A move the app can't save** takes the row back to where it was, with the message.
- **An open row and the Timeline's form** slide in, 300 ms, as menus and sheets do. The rows under an open row are at their
  place at once, so nothing you press moves away.
- **A category that folds or opens** has no movement: the table doesn't have it.
- **Found on the way:** the way back of a screen of Settings and another section, pressed one right after the other, could leave
  Forward leading nowhere. The slide of before hid it. The address now waits until the browser has gone back.
- **A section pressed while the page still loads stays open.** The address of before took its place once the data came: Settings,
  pressed then, opened on the screen a reload had left.
- **The page is drawn once as it starts,** when all of its data is there. Drawn after each piece, it opened 11 to 14% slower.
- **The browser tests run on a day of their own,** a Saturday in December. On the computer's they failed on a Monday, when a week
  has one day, and on 1 January they would have failed for a month and a year too. The app is right on both days.
- **The older buttons are gone:** the demo's line and the message at the foot have the app's own, 44 px high.

**S3b.14, the end**

- **One walk through the whole app** (`e2e/walk.ts`) for the checks of every screen: a new screen, menu or dialog is added there
  once. In English it is `sweep.spec.ts`, and in Spanish and in the 8 looks `everywhere.spec.ts`.
- **An open question keeps the words it was asked with** if the language changes behind it. Nobody can change the language with a
  question open, so only that test sees it.
- **The words of the second metric** are a little darker in Ink & mint, light (`#007b66`): in the example of the “i” they were at
  4.41:1. The line keeps its colour.

**S3b.15, a press keeps its button while the page moves**

- **What the review found:** in `e2e/motion.spec.ts`, the second press on “All” of a card in Stats didn't close it, 2 times in 8
  (4 in 10 here). Both were true. **A person could lose that press:** “See less” crosses about 840 px in 300 ms at 1280 px wide,
  and the browser gives a press to what is under the pointer as it is let go. A second press in the same place landed on a
  neighbour, whose records it opened, and one held for 80 ms on “Chart it”, or on the card, which turned back. **And the test
  was late:** it pressed where the button had been 25 ms before.
- **The app is fixed** (`press.ts`), on every screen: a press is of what it began on, if that moved and the pointer didn't; and a
  second press in the same place, while what the first one set off still moves, is of the same button. A pointer that leaves
  the button by itself takes its press with it, as before.
- **The test** holds what moves from the look to the press. Two new ones, which fail without the fix: a press held while the
  button moves away, and two presses in the same place.

**S3b.16, menus seen whole, and four empty screens**

- **Under, over, or beside.** The rule is in `design.md`, “Menus”. Under and over it keeps clear of the bars, as before.
  Beside the name it does too, and goes over the bar at the top only in a window too low for both.
- **Beside, it keeps off the line under the name too,** where there is room. It can cover the row's own button and the rows
  around it: its title says whose it is.
- **A name with no room beside it,** in a low window under about 750 px wide, is covered: the menu is whole all the same.
- **If the page scrolls with a menu open,** the menu finds its place again and stays whole. Before, it went with its row.
- **“On a phone” is up to 640 px wide,** as for the calendar. A phone on its side has the menu beside the name; its window is
  lower than most menus, so there it scrolls, with the last choice in view cut in half.
- **In the sheet the focus starts on the title,** so Enter pressed twice doesn't choose the first thing.
- **Archived and Deleted have no button in their card:** what fills them is done from a metric's menu, and their line says so.
  Paused has “Pause everything…”.
- **A menu opened right after archiving something stays open.** The message with “Undo” comes once the save ends, and took the
  focus from it, which closed it. Now it leaves the focus where the user has gone: in an open menu or in a box to type in.
- **Every menu is tested** (`e2e/menus-whole.spec.ts`): the Log's, Timeline's and Settings', by the name and by the “⋯”, with its
  row at the top, in the middle and at the bottom, in the six windows of the review. And ten thousand made-up rows, in
  windows of every size (`menuPlace.test.ts`).

## To check by hand, session 3b

Each step adds its lines here as it is merged. How to start is under “To check by hand, session 1”. The metric creator goes
first in the message at the end.

**What the review found (S3b.15 and S3b.16)**

1. On the Log of the demo, put Sleep in the middle of the window and press its name: the whole menu is beside it, with
   “Delete…” in view. Do the same with a row at the top and one at the bottom: the menu is under it, then over it. Try the
   “⋯” too.
2. In Settings → Metrics and categories, press the “⋯” of a metric in the middle: the same. Then the “⋯” of a category, of an
   event in Timeline, and of the day.
3. Make the window very low, about 300 px: the last choice in view is cut in half. Move the wheel over the menu: the rest
   comes.
4. On a phone, or in a narrow window: press a name. The menu comes from the bottom, whole, with the same title. Press
   beside it: it closes, and nothing under it is pressed.
5. In Settings, open “Lists”, “Paused”, “Archived” and “Deleted” with nothing in them: the same card, each with its icon.
6. In Stats, turn a card at the right and press “All 9” twice, as fast as you can, without moving the mouse: it opens and
   closes, and no neighbour turns or opens.

**The creator: the frame, Name and Answer (S3b.7)**

1. Press “New metric”. Press a template, Meditation: it opens Save, filled in. Press “Name” above, and what you had is there.
2. Open it again and write “gym”, then “gimnasio”: both find Exercise. Write the name of a metric you have: its card is
   first, and pressing it opens it.
3. Write “Guitar” and press “Create “Guitar””. Press the four answers, one after another: the card under them changes, and
   “Back” and “Next” don't move.
4. In Amount, write “min” and use the row under “Try it”: press “+ Add”, move it, press “Done”. Then “+1 button”, and press
   it. Close everything with “Discard”: the Log has nothing of it.
5. In Amount, open “Limits and step” and write From 20 and To 10. Close it and press “Next”: it opens by itself on the
   mistake.
6. In Rating, open “Limits and step”, write 1 to 5 in steps of 1, and choose “Buttons”, then “Number”: the row follows.
7. The same on a phone: it fills the screen, with the buttons always at the foot.

**The creator: the goal (S3b.8a and S3b.8b)**

1. In “New metric”, “Guitar”, Amount, with “min” as its unit, press “Next”. Press the five cards, one after another. Each one
   asks only for what it needs.
2. “Get to”, “By days”, 4 days a week with 20 min or more, ideal 5. Under it: “2 of 4 days, going well”, with the ring.
3. Press “In total” and write 100. Press “By days”: the 4 and the 20 are there. Press “In total”: the 100 too.
4. “Stay under”, “By days”: at most 2 days a week with 3 or more. Change “or more” to “or less”.
5. Go back and choose “Levels”, then “Next”: no “Stay between”. With “Yes or no”: “Get to” has a list of which days.
6. In the demo, edit Energy, open “Goal”, and choose “Stay under”: it asks which way is good, in a card of its own.
7. The same on a phone, and in Spanish.

**The creator: Save (S3b.9a)**

1. In “New metric”, write “Guitar practice” and go to Save: the first two icons are a guitar and notes. Press the fifth one:
   none moves. Press the arrow, write “sueño”, choose the moon, and close with the arrow: the moon is the first.
2. With the goal of 4 days a week, press “+ Add” in the preview: 2 of 4 becomes 3 of 4. The Log has nothing of it.
3. In “Category”, choose “New category…”: its name and its colour are there. Close with “Discard”: no category was made.
4. Open “Colour, first day and more”, write “soon” as the first day, close it and press “Create metric”: it opens again on the
   mistake.
5. “Create metric”: the Log opens on its row.

**The card that edits (S3b.9b)**

1. In the demo, press the name of Exercise, then “Edit”: six lines, each with what it is now. “Save” is off. Open each one and
   press “Back”: “Save” is still off. Press Esc: it closes and asks nothing.
2. Open it again, press “Goal” and write another number of days. Press “Back”: the line shows before and after, and the button says
   “Save 1 change”.
3. Under “Before saving”, read the line of “The past too”, then choose it: the streaks and the days met, before and after.
4. Press “More”, switch on “Important” and press “Back”: “Save 2 changes”. Press Esc: it asks. Press “Keep editing”, then save.
5. In its menu, press “History”: both changes are there. Undo the last one.
6. Edit Energy, open “Answer” and write 5 as the highest: Answer and Goal change, with the same goal on the new range.
7. Edit Coffee, open “Name” and delete it. Press “Back”: the line says what is wrong. Press “Save 1 change”: it opens on the box.
8. The same on a phone, and in Spanish.

**The menus (S3b.2)**

1. Your own case. Press “Start my own” and make one metric. On the Log, press the name of its category: the menu says
   “Category · 1 metric” and has six choices. Press outside, and at once the name of the metric: its whole menu opens.
2. On the demo, move the mouse over a metric: “⋯” shows before its button, and nothing moves. Press it, then press the name
   of the next metric. Do the same with the last metric of the page, whose menu opens over it or beside it.
3. Open a row with “+ Add”. Its name closes it now, and “⋯” opens its menu.
4. In a category's menu: “New metric here”, and choose a template of another kind. In Save, its category is the one you came
   from. Then “Change name and colour”, and “Put its metrics in order”.
5. On a phone, or with a narrow window and touch: no “⋯”, and the name opens the menu.

**The corrections in Stats (S3b.3)**

1. In Stats, Month: Alcohol, with a slip, has “!” and how many, not “↓”. The same in the main chart, under its weeks, and in
   Months at a glance.
2. Year, on a phone or in a narrow window: Focused study says “Each month · goal 20 h a month” with no “met in July”. On the
   laptop, with “So far” in view, it is beside it.
3. Take a goal of at most 2 a week and log 2.03: every place says 2.03 and “!”, never “2”.
4. Year: the circles of Reading session, beside a taller card, are three rows of four and fill it.

**The calendar (S3b.4)**

1. On the Log, press the calendar beside the arrows. Go back a month or two: the days with an amber dot are the ones in “Days
   to fill in”. Press the month's name and choose another one. Press a day: it opens.
2. Open it again and use the keys: arrows, Page Up, Enter. Then open it and press Esc.
3. In Timeline, press “New event”. In “When”, write “ayer”, then “22/12”, then “22 dic 2025”, and leave the box each time. Write “pronto”: it says why it
   can't be used, and nothing is lost.
4. Press “Pause everything…” at the foot of the Log and open the calendar of “Until”: it stands over the window, and Esc
   closes only the calendar.
5. The same on a phone, or with a narrow window: it comes from the bottom, and its arrows don't move from month to month.

**Two dates in Stats (S3b.5)**

1. Your own case. In Stats, press the dates beside the arrows. Pick 3 October, then 20 October: the button says “See 18 days”
   and Stats hasn't changed. Press it. Open it again, pick 10 November, then 25 November: they never change places.
2. Pick a “From” and move the mouse: the band follows it. Press a day before it: that one is the new “From”.
3. Write both dates: “3 oct”, Tab, “20 oct”, Enter.
4. Pick something and press Esc, then again and press outside: Stats is as it was.
5. “From an event”: press one, and it goes from that day to today. Press “More”: all of them are there.
6. On a phone: one month, and the button always in view at the foot.

**The app's own questions (S3b.6)**

1. In “New metric”, write a name and press Esc: the app asks, and “Keep editing” has the focus. Press Esc again, and again:
   it asks every time and nothing is lost. Then “Discard”.
2. The same, and press the browser's Back, or Alt and ←: it asks too, and the page behind stays.
3. On a past day of the demo, open the day's menu, then “Delete this day”. Press Enter: that is “Cancel”. Do it again with
   “Delete”.
4. “Start my own”, at the top: the same look, with “Save a copy” inside. On a phone it comes from the bottom.

**Timeline (S3b.10)**

1. Press “New event” on a wide window: the form is beside the events. Write a title and press Esc: it asks. “Keep editing”,
   choose a tag and press “Add”: the event is in its month, and the focus is on its “⋯”.
2. In the “⋯” of an event: “Edit”, change its day to another month, and save. Then “Delete”: it goes at once. Press “Undo” in
   the message.
3. “See that month in Stats”: the main chart is on that month. The Timeline is as you left it when you come back.
4. Press the line of figures under a month: every metric opens, with the days it is compared with. In this month, both
   columns have the same days.
5. Press the search and write a word without its accent. Then press two tags: the count is beside the title. Close the search.
6. On a phone, or in a narrow window: the tags are one row that slides, and the form comes from the bottom.
7. Press “Start my own”, make a metric, and add an event: the six tags are there, as in the demo.

**Settings (S3b.11a)**

1. Open Settings: everything fits on one page. Press a palette, “Dark” and “A” with the plus: each shows at once, and
   “Saved” is beside the title.
2. Press each line: its screen opens. Go back with the arrow, with the browser's Back, and with Forward again. You are on
   the line you pressed.
3. On “Archived”, reload the page: it is still there. Press “Log” and then “Settings”: the same. Press “Settings” again: the
   first page.
4. In “Metrics and categories”, press “New category”, write half a name and press Esc: it asks before losing it.
5. Pause a metric from the Log, and open “Paused”: it says until when. Press “Resume”, then “Undo” in the message.
6. On a phone: “Archived and deleted” is one line, and its screen has the two.

**The lists of Settings (S3b.11b)**

1. In “Metrics and categories”, drag a metric by its dots into another category, with the mouse and with a finger. Press Esc in
   the middle of another drag: it stays where it was.
2. With the keyboard: Tab to a “⋯”, Enter, “Move down”. The focus is still on that “⋯”, so you can do it again.
3. Search for a word without its accent, then for the name of a category: it shows whole.
4. In “Lists”, make one with four metrics. Drag one by its dots, then move another with the arrow keys. On the Log, its chip
   shows them in that order within each category.
5. Archive a category from its “⋯” and open “Archived”: its metrics are under it, each with its days. Press “Use again” on the
   category: all are back. Do the same with one metric alone.
6. In “Deleted”, a deleted category has its metrics under it. Restore one alone: it comes back in “Other”.

**History, deleting and pausing (S3b.12)**

1. In the demo, change the goal of Exercise, then its icon and its name together. In its menu, press “History”: “Higher goal” or
   “Lower goal”, with before and after, and “2 changes”. The days are never touched.
2. Press “Undo” on the older one: the same sheet says what it will do. Press Esc: you are back on the list, on that “Undo”.
   Press it again and confirm: the list has a new entry, and the older one says “Undone”.
3. In the menu of Sleep, press “Delete”. Read what goes. Write “sleep”: Delete stays off, and Enter does nothing. Write
   “Sleep”: Delete works. Press Esc instead.
4. Delete it now, and press “Undo” in the message. Then delete a whole category: its sheet names its metrics.
5. Delete a metric you have just made, with nothing logged: it goes at once, with “Undo”.
6. In the menu of Coffee, press “Pause…”. Press the four lengths, one after another: “From”, “To” and the day it comes back
   follow. Pick another day in “To”: no length is chosen. Press “Pause”, then “Undo” in the message.
7. The same on a phone, and in Spanish.

**Movement (S3b.13)**

1. On the Log, press the arrow back three times, fast: three days back, and each day comes from the left. Press “+1” on Coffee
   while the day is still sliding: it counts.
2. Press “+1” on Coffee twenty times, fast: it says 20 more, and nothing blinks. Its ring moves to its new length.
3. On a day with nothing logged yet, today, log one thing: the day's circle closes and the flame grows once.
4. Archive Water: it fades, and the rows under it go up. Press “Undo”: it comes back and they make room.
5. In Stats, turn a card and press “All 9”: it widens and its neighbours move. Press “See less”: it goes back.
6. In Settings, press two palettes, one right after the other: the second one stays. Open a screen and go back: it slides from
   the right, then from the left. The creator's steps do the same.
7. In “Metrics and categories”, drag a row slowly: it is under the pointer, and the dots at its sides say where it lands. Let it
   go: it settles there. Press Esc in the middle of another: it goes back.
8. In Windows, Settings → Accessibility → Visual effects, turn “Animation effects” off, and go through every screen: nothing
   moves. Turn it on again.

## To check by hand, session 3a

Each step adds its lines here as it is merged. How to start is under “To check by hand, session 1”.

**Faults of the look (S3a.2)**

1. On the Log, open Energy: the handle of its bar is solid, and the goal is a line across the bar. Try the four palettes in
   Settings.
2. In Stats, under Months at a glance, move the mouse from one month to the gap beside it: the label goes. The same between
   two bars of By weekday.
3. In Stats, a metric with a limit that was passed (Coffee) has a circle with an exclamation mark, never an arrow down.
4. In Stats, on Study's card, a short day is a low piece, not a whole circle.
5. Open `localhost:5173/?demo-days=400`: the demo has 400 days. Log something in it and reload: it stays.

**Lists and switches (S3a.3)**

1. In the creator, step 4, open “Category”: round corners, a dot per category, a check on the chosen one. Then “Comes after”,
   under “More”.
2. In step 3, choose “Reach” and “Set weekdays”: the days are chips. “Important” in step 4 is a switch.
3. In Settings, under Lists, press “New list”: each metric has a round tick, and its whole line presses it.
4. In Stats, press the dates and open “From an event”: the same look.

**Saving with “Done” (S3a.4)**

1. On the Log, open Sleep, type 6.25 and press the page beside it: the row closes, and the message says “6.25 h wasn't saved
   in Sleep”. Press “Recover”: the number is back in the row. Press “Done”, and only now it is stored.
2. Do the same, but press the arrow to yesterday, the ring, or Stats in the bar, and “Recover” from there: it comes back to
   the day and the row.
3. Open Sleep again and press “Clear”: it goes at once. Press “Undo” in the message.
4. With a row open, press another row's button: one closes and the other opens, with one press. Then the same with “+1” and
   with a tick.
5. Press Coffee's “+1” three times. Open its total, press − and “Done”: 2.
6. Type a number in an open row and reload the page: the browser asks first.

**An open row, “+1” and “Done” (S3a.5)**

1. On the Log, open Diet, Sleep, Alcohol and Coffee's total one after the other, in light and in dark: a sunken box, with
   what is pressed standing out of it, and the name, the line and the ring where they were.
2. Press Coffee's “+1” quickly about twenty times: it neither moves nor blinks, and the total says 20.
3. In Alcohol, the circles fill from the floor in amber, and “None” is empty.
4. In dark, open “New metric”: “Next” has no glow and the same quieter colour as “Done”.

**A day with nothing logged (S3a.6a)**

1. In the demo, open yesterday on the Log and Clear “Journal entry”: it asks for “Written” or “Not today”, and its card in
   Stats counts one day less, not one “no” more.
2. New metric → Yes / no → on screen 4, under “What if you log nothing one day?”, pick “Stays blank”: the preview shows both
   answers. Pick “Counts as “no””: one tap again.
3. The same with an amount, a rating and levels: what it offers changes with the answer. With the goal “None at all”,
   “Required” comes chosen, and a line says why. Pick another, change the goal, and it stays.
4. Edit “Diet”, pick “Stays blank” and save. Its History says it in one line, and Undo brings “required” back.

**Levels and “none at all”, by day (S3a.7a)**

1. In Stats, by month, look at the cards of Alcohol, Sugary drinks and Sleep quality: circles that fill like those of the
   Log. Without alcohol it is an empty ring; with it, amber.
2. Put Alcohol in the main chart: the days without are joined by a band, and what is under the chart names each level.
3. In a week, today's ring is in dashes until you answer it.

**Levels in columns (S3a.7b)**

1. In Stats, choose 6 months: Sleep quality has a column a week, with an empty part for “Bad”; Alcohol and Anger have only
   the days above “None”, and a dot in a week without.
2. Choose Year: a column a month, with its number over Alcohol and Anger.
3. Put Sleep quality in the main chart, by week and by month, and point at a column: it says its days level by level.

**The ranges (S3a.8a)**

1. Stats has Week, Month, 3 months, 6 months, Year and All. There is no “12 months”.
2. Choose All in a log that began this year: the same drawings as Year, with the dates of your log.

**The year on the cards (S3a.8b)**

1. In Stats choose Year. Reading session has twelve circles with the days of each month inside; the months before the demo
   began are faint, with no number. Put the mouse on one.
2. Sleep has a line a week, in a band from its lowest to its highest day, and under each letter that month's average. On a
   phone there are no averages.
3. Choose Month and look at a card beside a taller one, such as Reading session beside Focused study: its dots are larger,
   and there is no empty band above them.

**The year in the main chart, and the line (S3a.9)**

1. In Stats choose Year and chart Exercise: twelve small months. Point at a day, then press the name of a month: it opens
   that month.
2. Chart Sleep: a line a week from January to December, in its band. Choose Month: under the chart, “7-day average” and “Each
   day” come first and larger, and the line reads over the shape of each day, also where it is below the goal.
3. On a phone, Year with Exercise has three months a row. Tap one.

**Two picked dates (S3a.10a, S3a.10b)**

1. In Stats press the date in the range bar and pick 18 days, such as 7 to 24 December, with Focused study charted. The
   goal is 12.9 h and the ideal 20.6 h in the words and on the lines of “So far”, and under the number is a day's average.
2. Reading session, with 3 days a week, asks for 8 days in them, and Coffee, with 2 a day, for the same average as always.
3. Pick the first and the last day of a month: the range becomes that month, with its name and its arrows.

**Months at a glance (S3a.11)**

1. In Stats, Months at a glance: Journal entry, asked for on Monday, Wednesday and Friday, says “7 of 12”, and Changed the
   sheets “2 times”. On a phone, “7/12”.

**The “i” (S3a.12)**

1. In Stats, at the top right of the main chart, point at the “i”: it lifts. Press it with Focused study in Month: it
   explains “So far” and the capsules. Close it with Esc, with its ✕, by pressing outside, and with the button.
2. Choose Exercise, then Year, then Sleep, and press it each time: the example and the words are those of the drawing.
3. Compare Sleep with Coffee and press it, then “How are they compared if they are measured differently?”, and go back.
4. The same button is on Months at a glance, By weekday and How your metrics move together; there, open the grid of all
   pairs first. On a phone it comes up from the bottom.

## To check by hand, session 2

Each step adds its lines here as it is merged. How to start is under “To check by hand, session 1”.

**Moving and pressing (S2.3)**

1. On the Log, with a wide window, open Energy and drag its bar with the mouse. Then press somewhere on its line.
2. In Stats, press a card, and at once press where “All” will be, before it has turned. It opens with every record.
3. In the app (`npm run dev` in `desktop/`), with Windows at 150%, the window opens whole: its title above, and the foot of
   the page over the taskbar.

**The look (S2.4)**

1. At the top of the demo, press “Start my own”: a box with “Save a copy”, “Cancel” and “Delete and start”. Press Cancel.
2. In Settings choose Spanish and the large text, and look at the Log on a phone: every line under a name shows whole.
3. In Stats choose “Compare with…”, then try the four palettes in Settings. Each name has the colour of its line.
4. In Stats, the icon of the “Logging” card is as large as the others.
5. Create a metric: its fields have an outline you can see.

**Data of another version (S2.5)**

1. With `npm run dev` running, open a private window at `localhost:5173/parts.html`, press F12, and in the Console paste
   this, which makes a small made-up database there:
   `const db = await (await import('/src/db/browser.ts')).browserDriver(); await db.batch((await import('/src/testing/otherVersion.ts')).otherVersionStatements(3)); await db.close()`
2. Open `localhost:5173` in that window: “Your data is from an earlier version”. Press “Save a copy”: the file is in your
   downloads.
3. Press “See the demo”, change something, then “Leave the demo”: you are back at the same screen.
4. Press “Start from zero”, then “Continue”, then “Cancel”: nothing changed. Do it again with “Delete and start”: the
   welcome screen opens.

**Answering: ratings and amounts (S2.6a)**

1. In the Log, press “Rate” on Happiness: a dash, the bar's handle in the middle. Close it with Esc: still “Rate”.
2. Open it again and drag the bar: the number changes with two decimals and nothing around it moves. Press “Done”.
3. Open Diet: “goal 7” is marked under the bar.
4. Open Focused study: press a quick value, then + and −. The slim bar and the words under it follow. Type a number and
   press Enter: the row closes.
5. Press Coffee's total: the same panel opens. +1 still adds one without opening anything.
6. Open Weight: the slim bar shows where you are inside 70 to 75 kg.

**Answering: levels and two words (S2.6b)**

1. In the Log, press “Pick” on Alcohol: four tiles, their circles from empty to full. Press “Low”: the row closes with it.
2. Open it again and press “Low” once more: the answer is taken back.
3. Open Sugary drinks after answering it: the check is on “None”, and “Had one” has the metric's icon.
4. Open Journal entry after answering it: a check for “Written” and a dash for “Not today”.

**Small drawings, and yes or no in Stats (S2.7)**

1. In the Log, look at the small curve of a metric without a goal, such as Stress or Happiness: a quiet week is nearly flat.
   Clear one day in the middle of the week: the line crosses it with dots.
2. In Stats, find Exercise and press Week, Month, 3 months, Year and All: the same dots in every range, the numbers above
   agree with them, and the letters stand under their columns.
3. Look at Alcohol in a month: a day with a slip is a ring, a day without is a full dot.
4. The same on a phone, about 390 px wide.

**The cards of an amount (S2.8b)**

1. In Stats, press Month and find Focused study. Move the mouse over its two small charts: a label says the day, its amount
   and the total up to it, and never covers the capsule it is about. It goes when the mouse leaves.
2. In Coffee, the capsules over the limit are the strong ones, and the title of the second chart says how many are left.
3. Press Week, 3 months, Year and All: the capsules become weeks, then months, and the numbers above don't change with them.
4. On a phone, about 390 px wide, each card has one chart. Tapping it turns the card, with no label.
5. The same in light and in dark: the two boxes, the pale capsules and the strong ones are all easy to see.

**The main chart of an amount (S2.8c)**

1. In Stats, press Month and pick Focused study in the main chart. There are two boxes, “So far” and “Each day”, on the same
   days. Move the mouse over either: the day has an outline below and a dot above, and the label never covers them.
2. Under the days, each week has its total and its sign. Point at a day: the label says how that week went.
3. Press a day and then “Open in the Log” in the label: it opens that day.
4. Pick Coffee and press Year: a capsule per month with the limit’s line, and “So far” says when the limit was passed.
5. Press 3 months, then Day, Week and Month under “Group by”. On a phone, Day can’t be chosen there: it would be too thin.
6. Open “Show as table”: the same numbers, with a “So far” column in a month or a year.
7. Pick Exercise, 3 months, Week: capsules of days done with the goal’s line. By day it is still the calendar of dots.

**Months at a glance (S2.9)**

1. In Stats, go down to Months at a glance. It shows the whole year whatever range is picked at the top: press Week and All,
   and nothing in it changes.
2. Look at the cells with a goal: strong colours, a sign and a number. Try it in light and in dark, and in Green & amber,
   where the ideal is white in the dark.
3. Point at a month of Exercise: the label says its days, its days a week, and how many of how many in its whole weeks.
   Compare it with the card: choose that month at the top, and both have the same numbers.
4. Without a goal, each cell fills like water. Stress is about half full, Sadness almost empty. Its surface is the shape of
   that month’s days.
5. An incomplete month has diagonal lines, a dashed edge and “5 empty days” under its name. The demo may have none with 150
   days: open it with `?demo-days=340`.
6. Press any cell: the main chart opens on that metric and that month.
7. On a phone, or in a narrow window, it opens on the month still running. Move it sideways: the names stay.
8. With more than a year of days (`?demo-days=700`), the arrows beside the title go to the other years.

**By weekday (S2.10)**

1. In Stats, go down to Your patterns. Press Week at the top of the page: nothing in it changes. Press 3 months in its own
   range: it does.
2. Read the sentence and compare it with the bars. 38% should look like 38% of the pale column.
3. Press Tue: the list beside it becomes Your Tuesdays, and the line under the bars says how many Tuesdays. Press it again and
   the habits are back.
4. Press a habit in the list: its bars show, and its weekday is the bright one.
5. Choose Alcohol: the sentence says “You went without Alcohol”. Choose Water: it says how much counts.
6. Press Average with Sleep chosen: the line under the bars says where they start.
7. Press Compare every metric, in Chance and in Average. Press a name: it shows in the bars.
8. Point at a bar: a label with its days. With the keyboard, Tab goes from bar to bar and Enter opens one.

**How your metrics move together, the links (S2.11a)**

1. In Your patterns, the last panel. Read the links and press one: the two lists beside it change to its metrics. On the phone
   the page goes down to them.
2. Under Links of, choose Energy, then a metric you rarely log, then “all metrics” again.
3. Choose any two metrics and press the button between them: they change places.
4. Choose the same metric twice, then press Next day.
5. Open All pairs and press a square.

**How your metrics move together, the chosen pair (S2.11b)**

1. Choose Sleep and Energy. Read the sentence, the two groups and the difference.
2. Press Average, Each day and Over time. Move the mouse over each; on the phone, press and slide a finger.
3. Choose Exercise first and Water second, then turn them round with the button.
4. Choose a metric with levels, one you weigh every few days, and two that have nothing to do with each other.
5. Press Next day: the words say “the next day” wherever they talk about the second metric.
6. Unfold What it could mean, and press Open both in the main chart.

## To check by hand, session 1

**Before starting.** Nothing here is your real log. In `web/`, run `npm run dev` and open
<http://localhost:5173/?demo-days=150>. For a phone, make the window about 390 px wide, or press F12 and then
Ctrl+Shift+M. If the page or the development app says that its data is from another version, it holds something you
logged there before R.4b: delete it yourself, or use a private window. The installed app is not touched by any of this.

**The look**

1. Gear, at the top right → Palette and Mode. Look at the Log and Stats in the four palettes, light and dark.
2. Gear → Text size, large, and Language, Español. Look at the Log and Stats again, on a phone too.

**The Log**

3. Answer each kind at the end of its row: the tick of Exercise, “Written” or “Not today” of Journal entry, “+1” of
   Coffee and the arrow that undoes it, “Add” of Sleep (a number, with the values you use most), the bar of Water, and
   the levels of Sleep quality.
4. Press a metric's name, for its menu: Skip, then Undo in the message; Pause…; Archive.
5. Answer everything in one category: it folds to one line. Press the line to open it.
6. Press “… days to fill in” at the top: Fill in, Skip, and “Nothing to add”, each with Undo.
7. Press the arrow to yesterday and log something: the streak on today's Log doesn't change.
8. Make a list in Settings → Metrics → Lists, then press its chip over the categories.

**From a ring to Stats**

9. Press the ring of Focused study: Stats opens on this week. Go back with the browser's Back button: the same day and
   the same place. Then open a past day and do the same.

**Stats**

10. The range bar: each range, the arrows beside the date, and the date itself for two dates or two events.
11. The main chart: point at a day, press it, “Open in the Log”; the same with a finger and with the arrow keys. “Compare
    with…”, and “Show as table”.
12. Month, then the arrow to last month: read how Exercise and Focused study did, by the month's total.
13. Press the card of Sleep: it turns, and stays turned. Turn Water too. Then “All 8”, “Chart it”, and Esc. Look at the
    last cards, Logging and the archived ones (archive one first).
14. In Windows, Settings → Accessibility → Visual effects, turn the animations off: a card turns at once.

**Old addresses**

15. <http://localhost:5173/#records> opens Stats, and <http://localhost:5173/#missing> opens the Log on its days to fill
    in. Reload the page after changing the address.

**First days**

16. In a private window, open <http://localhost:5173/>: the welcome screen. Make a first metric, log it, and look at
    Stats and the Timeline.

**In the app's window** (`npm run dev` in `desktop/`)

17. Press a ring, then go back with Alt+Left, and again with the mouse's back button.
18. Open the calendar of the Log and the list of metrics over the main chart.

## Speed, before and after session 3b

Nothing got slower: at most +5%, where “no slower” means within 10%, but for one row of 8 ms explained below. Going from one
section to another takes about half of the time or less.

Medians of 5 runs of `npm run perf` on this PC, on 28 December 2026: 47aa065, the end of session 3a, and the page at the end of
this one, one just after the other, twice each. The numbers are the mean of both turns. The PC was at a third of its speed: the
check loop of `docs/dev-setup.md` read 296 to 383 ms, and 484 once, just before the new page with 200 metrics. “5 years” are
1,825 days, so the calendar's rows are on 5 years in the first column.

| Part | What | 5 years, 23 metrics: before (ms) | after | change | 1 year, 200 metrics: before (ms) | after | change |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Load | Log | 1979 | 1904 | −4% | 3024 | 2936 | −3% |
| Load | Stats, all time | 2365 | 2312 | −2% | 4021 | 3747 | −7% |
| Tab | Stats | 129 | 82 | −37% | 360 | 175 | −51% |
| Tab | Timeline | 99 | 58 | −41% | 205 | 94 | −54% |
| Tab | Settings (another page) | 103 | 48 | −54% | 308 | 81 | −74% |
| Tab | Log | 108 | 56 | −48% | 351 | 234 | −33% |
| Stats | Year | 142 | 146 | +3% | 595 | 624 | +5% |
| Stats | All | 223 | 219 | −2% | 506 | 504 | 0% |
| Stats | Day | 63 | 64 | +2% | 42 | 39 | −7% |
| Stats | Week | 31 | 31 | 0% | 31 | 29 | −7% |
| Stats | Month | 28 | 27 | −3% | 32 | 32 | −2% |
| Stats | 3 months | 106 | 107 | +1% | 435 | 450 | +3% |
| Cards | turn a card | 33 | 32 | −1% | 24 | 32 | +35% |
| Cards | all its records | 43 | 42 | −3% | 35 | 32 | −8% |
| Correlations | pick a pair | 30 | 31 | +4% | 48 | 49 | +3% |
| Correlations | Next day | 97 | 97 | 0% | 998 | 964 | −3% |
| Correlations | Same day | 64 | 64 | 0% | 527 | 518 | −2% |
| Correlations | open All pairs | 92 | 88 | −4% | 5044 | 5154 | +2% |
| Settings | Metrics and categories | – | 48 | new | – | 159 | new |
| Settings | Lists | – | 27 | new | – | 29 | new |
| Settings | Archived | – | 27 | new | – | 29 | new |
| Settings | back to its first page | – | 29 | new | – | 37 | new |
| Open | New metric, the creator | – | 47 | new | – | 126 | new |
| Open | Edit, on Coffee | – | 101 | new | – | 186 | new |
| Open | the calendar of the Log, on its month | – | 38 | new | – | 44 | new |
| Open | its months of the year | – | 26 | new | – | 25 | new |
| Log | Coffee +1, with the save | 21 | 20 | −4% | 86 | 64 | −25% |

- **“Tab, Settings” isn't the same page:** before, everything in Settings was on it, and now it is a short first page. What was
  there is in the rows of “Settings”, a press away.
- **Sections open sooner** because a View Transition no longer takes a picture of both pages first (S3b.13).
- **“Turn a card”, with 200 metrics, is one frame of the screen more or less.** Measured alone three more times, it was 26, 26 and
  34 ms before, and 26, 33 and 27 after.
- **The page opened 11 to 14% slower for a while,** in S3b.13: it was drawn again after each piece of the data. Now it waits
  for all of it, and it opens as fast as before.

## Speed, before and after session 3a

Nothing got slower: at most +9%, where “no slower” means within 10%. “Year” and “All” are faster than before the session.
They weren't at first: with 200 metrics a year took 40% longer than “12 months” did, because every card listed the days of
the year again to split them into weeks and months. Now they are split once for all of them (`bucketsOf` in `stats.ts`),
which “All” gains from too.

Medians of 5 runs of `npm run perf` on this PC, on 27 December 2026: b73c1c8, the end of session 2, and the page at the end
of this one, twice each. The PC was at a third of its speed or less: the check loop of `docs/dev-setup.md` read 310 to 381 ms
with 23 metrics, and with 200 metrics 317 to 332 ms in one turn and 390 to 494 in the other, each version just after the
other there. So the milliseconds with 200 metrics are higher than in the table of session 2; compare a row with itself. The
numbers are the mean of both turns. A turn in which the PC took over two minutes to make the 200 metrics was left out, and
both versions measured again.

| Part | What | 5 years, 23 metrics: before (ms) | after | change | 1 year, 200 metrics: before (ms) | after | change |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Load | Log | 1824 | 1895 | +4% | 3913 | 3628 | −7% |
| Load | Stats, all time | 2281 | 2264 | −1% | 5132 | 4658 | −9% |
| Tab | Stats | 130 | 117 | −10% | 468 | 461 | −1% |
| Tab | Timeline | 95 | 101 | +6% | 250 | 264 | +6% |
| Tab | Settings | 90 | 95 | +6% | 358 | 358 | 0% |
| Tab | Log | 102 | 106 | +4% | 461 | 444 | −4% |
| Stats | Year (before: 12 months) | 135 | 127 | −5% | 756 | 686 | −9% |
| Stats | All | 297 | 211 | −29% | 746 | 573 | −23% |
| Stats | Day | 63 | 56 | −10% | 43 | 43 | 0% |
| Stats | Week | 34 | 26 | −26% | 38 | 36 | −5% |
| Stats | Month | 27 | 26 | −3% | 37 | 37 | +1% |
| Stats | 3 months | 91 | 91 | 0% | 534 | 548 | +3% |
| Cards | turn a card | 31 | 33 | +9% | 32 | 31 | −4% |
| Cards | all its records | 44 | 45 | +1% | 34 | 29 | −13% |
| Correlations | pick a pair | 28 | 30 | +6% | 49 | 52 | +5% |
| Correlations | Next day | 83 | 84 | +1% | 1150 | 1168 | +2% |
| Correlations | Same day | 57 | 56 | −3% | 609 | 640 | +5% |
| Correlations | open All pairs | 86 | 83 | −3% | 5470 | 5866 | +7% |
| Log | Coffee +1, with the save (before: or Undo +1) | 23 | 21 | −8% | 110 | 101 | −9% |

- **“Year” and “12 months” aren't the same drawing:** twelve calendars for a yes or no and for levels, a band round each line,
  and always from January to December. They are the nearest there is.
- **“Undo +1” is gone,** so that row is now only the press of “+1”.

## Speed, before and after session 2

Nothing got slower: at most +9%, where “no slower” means within 10%. With 200 metrics the long ranges and the links of
Stats are five times faster: the months are drawn as they come near, and the last two parts have a range of their own, so
a new range at the top no longer works them out again.

Medians of 5 runs of `npm run perf` on this PC, on 26 December 2026: c87033c, before the session, and the page at its
end, in turns, twice each. The PC was on battery, at a third of its speed (the check loop of `docs/dev-setup.md` read 322
to 371 ms, and once 454, just after a build). Compare the two with each other, not with a run at full speed. The numbers
are the mean of both turns. With 200 metrics the PC slowed down further in the second turn, to 441 ms, so that turn was
left out and measured again, both versions.

| Part | What | 5 years, 23 metrics: before (ms) | after | change | 1 year, 200 metrics: before (ms) | after | change |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Load | Log | 1800 | 1795 | 0% | 2841 | 2830 | 0% |
| Load | Stats, all time | 2681 | 2193 | −18% | 7137 | 3839 | −46% |
| Tab | Stats | 114 | 124 | +9% | 421 | 355 | −16% |
| Tab | Timeline | 92 | 98 | +7% | 239 | 204 | −15% |
| Tab | Settings | 93 | 99 | +7% | 280 | 289 | +3% |
| Tab | Log | 109 | 97 | −11% | 346 | 362 | +5% |
| Stats | 12 months | 269 | 136 | −49% | 3413 | 711 | −79% |
| Stats | All time | 737 | 312 | −58% | 3232 | 655 | −80% |
| Stats | Day | 84 | 63 | −25% | 56 | 37 | −35% |
| Stats | Week | 53 | 34 | −35% | 48 | 33 | −31% |
| Stats | Month | 47 | 26 | −44% | 52 | 35 | −33% |
| Stats | 3 months | 188 | 94 | −50% | 2559 | 477 | −81% |
| Cards | turn a card | 44 | 35 | −21% | 31 | 26 | −17% |
| Cards | all its records | 69 | 44 | −36% | 67 | 34 | −49% |
| Correlations | pick a pair | 57 | 30 | −47% | 89 | 44 | −51% |
| Correlations | Next day | 185 | 90 | −51% | 4808 | 964 | −80% |
| Correlations | Same day | 121 | 58 | −52% | 2419 | 519 | −79% |
| Correlations | open All pairs | – | 82 | new | – | 4801 | new |
| Log | Coffee +1 or Undo +1, with the save | 22 | 22 | −4% | 95 | 93 | −2% |

- **“Open All pairs”** is new: the grid was drawn with the page before. With 200 metrics it is 20,000 squares.
- **The chart is Sleep’s in both,** by day too. An amount has no “Day” over a year any more.

## Speed, before and after session 1

Nothing got slower: at most +4%, where “no slower” means within 10%. Medians of 5 runs of `npm run perf`, on this PC,
on 25 December 2026.

The PC ran at a third of its speed that day (the check loop of `docs/dev-setup.md` read 317 to 372 ms, where full speed
is about 113), so the two versions were measured back to back, twice each: 7c9b095, before the redesign, and the page at
the end of session 1. Compare them with each other, not with a run at full speed.

| Part | What | 5 years, 23 metrics: before (ms) | after | change | 1 year, 200 metrics: before (ms) | after | change |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Load | Log | 2083 | 1855 | −11% | 3399 | 2925 | −14% |
| Load | Stats, all time | 4849 | 2720 | −44% | 10810 | 7300 | −32% |
| Tab | Stats | 437 | 123 | −72% | 1076 | 420 | −61% |
| Tab | Timeline | 398 | 96 | −76% | 816 | 239 | −71% |
| Tab | Settings | 447 | 104 | −77% | 862 | 269 | −69% |
| Tab | Log | 420 | 107 | −75% | 907 | 349 | −62% |
| Stats | 12 months | 378 | 272 | −28% | 4392 | 3399 | −23% |
| Stats | All time | 1585 | 780 | −51% | 3307 | 3246 | −2% |
| Stats | Day | 1556 | 245 | −84% | 944 | 134 | −86% |
| Stats | Week | 539 | 109 | −80% | 748 | 92 | −88% |
| Stats | Month | 407 | 52 | −87% | 718 | 54 | −92% |
| Stats | 3 months | 250 | 212 | −15% | 2572 | 2643 | +3% |
| Correlations | pick a pair | 126 | 47 | −63% | 178 | 86 | −52% |
| Correlations | Next day | 250 | 174 | −30% | 4749 | 4929 | +4% |
| Correlations | Same day | 187 | 119 | −36% | 2435 | 2488 | +2% |
| Log | Coffee +1 or Undo +1, with the save | 24 | 21 | −13% | 100 | 93 | −7% |
| Cards | turn a card | – | 45 | new | – | 36 | new |
| Cards | all its records | – | 63 | new | – | 59 | new |

- **Records and Missing data** have no page to load any more. “Turn a card” takes the place of the first.
- **A load** is timed from an empty page until it shows on screen. It was until the first card was in the page, before
  its styles and layout, and after a change of address that the page now follows by itself: the redesign looked slower
  than it is. Both versions were measured the new way.
- **Two things were slower at first,** and were put right in the last step: grouping the chart by week or month drew every
  card and table under it again, and a “+1” worked out the line of every row.

### At full speed, before the redesign

On `main` at 7c9b095, on 24 December 2026, with the check loop at 111 to 113 ms. Its “Load” rows are timed the old way.

| Part | What | 5 years, 23 metrics (ms) | 1 year, 200 metrics (ms) |
| --- | --- | ---: | ---: |
| Load | Log | 718.6 | 1310.1 |
| Load | Stats, all time | 1357.2 | 3428.5 |
| Load | Records | 869.4 | 1809.5 |
| Tab | Stats | 181.7 | 385.4 |
| Tab | Records | 179.2 | 370 |
| Tab | Timeline | 170.5 | 309.5 |
| Tab | Missing data | 176.9 | 300.1 |
| Tab | Settings | 184.4 | 319.8 |
| Tab | Log | 175.9 | 329.3 |
| Stats | 12 months | 139.6 | 1809.3 |
| Stats | All time | 545.6 | 1297.5 |
| Stats | Day | 579.4 | 405.6 |
| Stats | Week | 221.2 | 345.5 |
| Stats | Month | 147 | 276.6 |
| Stats | 3 months | 93.6 | 1027.8 |
| Correlations | pick a pair | 53.4 | 90.8 |
| Correlations | Next day | 104.6 | 1488.8 |
| Correlations | Same day | 73.2 | 908.5 |
| Log | Coffee +1 or Undo +1, with the save | 11 | 41.2 |
