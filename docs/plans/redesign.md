# Redesign

**Status:** session 1 of 3 in progress, started on 24 December 2026.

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

Session 2: Months at a glance, By weekday, How your metrics move together, and what the check by hand found.
Session 3: Timeline, Settings, creator, History, delete (R.6), movement (R.7) and the final check (R.8).

## Bridges, each with the step that removes it

None is left. The last one, the link to Records in Stats, went in R.5c.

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

## Safety list: the Log and missing days

Every row must be reachable at the end of R.4e.

- [x] Any past day, arrows and date
- [x] Lists, and the line “Morning hides 2 still to answer” with Show all
- [x] Important metrics first, with their mark
- [x] The menu: Edit, History, Skip, Pause, Archive, Delete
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

## To check by hand

*(Filled at the end of the session.)*

## Speed before the redesign

`npm run perf` on `main` at 7c9b095, on this PC, medians of 5 runs. The check loop of `docs/dev-setup.md` read
113, 113, 111 and 111 ms before and after, so the CPU was at full speed. “No slower” means within 10% of these numbers.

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
