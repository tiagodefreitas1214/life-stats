# How the design got here

**History, not needed for new work.** What stood in `docs/specs/design.md` until 29 December 2026 and isn't a rule any more: the
app before the Redesign, the decisions by date, what was tried, the open questions with their answers, and where each feature went.
The design as it is: [`docs/specs/design.md`](../specs/design.md). A section named here may have moved to a file in
[`docs/specs/design/`](../specs/design/log.md). "Today" is the app of 24 December 2026.

The design of the Redesign phase, begun on 24 December 2026 and built whole by 28 December. This file says what every
screen looks like and why, so it is the one to read before changing one; the steps, what was decided on the way and what
the user has to check by hand are in [`docs/plans/redesign.md`](redesign.md).

- **The engineering plan, the sketches and the icon list** it names are private documents. Everything needed is in this file and in `design/`.
- **Pictures** are in `design/`. The ones of today's app aren't copied: open it on the demo.
- **Sketches** are in `design/sketch/`, as code to read for exact sizes and colours (see its README).
- **Session 2’s pictures and sketches** are in [`design/session-2/`](../specs/design/session-2/README.md), approved on 25 December. They are newer: where one of them shows a part, it wins over an older picture.
- **Session 3a’s pictures and sketches** are in [`design/session-3/`](../specs/design/session-3/README.md), approved on 26 December. They win over every older picture, and [`explanations.md`](../specs/design/session-3/explanations.md) wins over the words in them.
- **Session 3b’s pictures and sketches** are in [`design/session-3b/`](../specs/design/session-3b/README.md), approved on 27 December: the calendar, the menus, the creator, Timeline, Settings, History, deleting and pausing. They win over every older picture.
- **Every number, name, unit and goal in a picture is an example.** The user chooses all of them.
- **The text wins over any picture or sketch.** Some were drawn before the last decisions: the old green of Green & amber, the bar with Goals, bars over time, dots on a line, stairs for levels, “Days you opened Life Stats”.

Life Stats gets one calm look with four palettes: the app opens on the Log, every goal shows as a ring, and records sit behind each metric’s card in Stats. It joins the design of 23 December, the 43 frames of the first sketch, the working sketch of Stats, the icon list, the screens of the app before the redesign, and the drawings of the three sessions that built it.

**Status:** the base is approved, and [ADR 0020](../adr/0020-one-look-four-palettes.md) replaces the part of ADR 0003 that kept the three styles, the palettes and the accents. Everything the Redesign covers is drawn and built, and waits for Tiago’s check by hand. Later phases draw their own parts, just before they are built.

## Start here, if you are the chat that changes a screen

It was almost a complete change of look, and no change of rules: what the app did before stays, except what “Deleted” lists.

| Open | What it is for |
| --- | --- |
| Engineering plan | Every rule, and the phases to come. The plan decides how a part works |
| `docs/plans/redesign.md` | What each step built, what was decided on the way, the app’s own numbers, and the safety lists |
| Working sketch of Stats | Its numbers for colours, shadows, sizes and times are the ones that were copied |
| First sketch, 43 frames | The first drawings of every section. Where it disagrees with this document, this document wins |
| [The repository](https://github.com/tiagodefreitas1214/life-stats) | What exists. `npm run dev` in `web/` opens it on the demo, and `/parts.html` there shows every part in every state and look |

**Where each part stands**

| Part | State |
| --- | --- |
| Colours, type, shape, shadows, the ring, icons, movement | Built, with their numbers here |
| Log, Stats and Records, Timeline, Settings, creator, History, delete, pause, welcome | Built |
| Profile, year goals, quitting, the new charts, the game | Not now. Each is made first and designed in its own phase |

**What the working sketch doesn’t do**

- Its 299 days are made up, all its goals are weekly, and it is only in English.
- Its calculations are there to draw with. The right ones are the app’s: `metrics/goals.ts`, `stats.ts`, `stats/series.ts` and `correlations/maths.ts`.
- Its code is one file, `project/Main.dc.html`: colours and shadows are at the start of `renderVals`, and the hover styles are in the `style` tag.
- It shows the Profile button already, to try the bar with five. The app gets that button later.

## Decisions so far

The rows of 24 December replace what the earlier design or the sketch says.

| Topic | Decision | Decided |
| --- | --- | --- |
| Ring | Every metric with a goal has one, with or without an ideal. It fills through the week, and its colour says how the goal is going against an even pace | 24 Dec |
| Cards in Stats | They follow the range picked above, as today: this week, a month, all time | 24 Dec |
| Yes or no | One button: a tap is yes. Not pressed counts as no once the day is over, and the app explains it. A required metric, one that stays blank and a “none at all” goal keep two answers | 24 Dec, and 26 Dec for the blank one |
| Streak on the Log | A day counts when you open the app and log at least one thing. How many things doesn’t matter. It has to be that day’s log, on that same day: filling in a past day is always possible and never repairs the streak | 24 Dec (it was: opening is enough) |
| Amounts | One total per day. You raise it during the day or type the final number at night. Nobody has to choose between adding and replacing | 24 Dec |
| Far behind | A sixth state of the ring, in red: it should push you to act | 24 Dec |
| Not reached | Grey. Red means you can still do something; grey means that week is over | 24 Dec |
| Ideal’s colour | The second colour of the palette: violet, indigo or mint. In Green & amber it is black in light and white in dark, because amber already means Behind | 24 Dec |
| Red in Coral & indigo | Crimson, only in that palette, so a main button never looks like an alarm | 24 Dec |
| Stats | Works as today, in a new drawing: main chart, cards with records behind, Months at a glance, By weekday, How your metrics move together. Only “Everything logged in this range” goes | 24 Dec |
| Sign of the ideal | A star, in the ring, the charts and the months. An important metric gets a pin instead | 24 Dec |
| Function and design | The plan decides how a part works; the design follows and only makes it clearer. Later features get their design when they are built, and the parts are chosen now with them in mind | 24 Dec |
| Turned cards | They stay turned until tapped again, so several records can be read at once | 24 Dec |
| Charts over time | An average is a line, with no dots on it. An amount that adds up is capsules from zero, by day, week or month. A yes or no is a dot per day, and capsules by week or month. By weekday keeps its bars | 25 Dec (it was: no bars, and a line by week or month) |
| Alcohol, smoking and the like | It depends on the goal. With “none at all”, a clean day is an empty ring and a slip fills in amber (26 Dec, it was: the clean days stand out). With no goal, the calendar shows when you did it and how much, with no judgement: many people only want to see it | 24 Dec |
| Finished category on the Log | It folds to one line with “4 of 4” once everything in it is answered. A press opens it again | 24 Dec |
| Category colours | Each category keeps its colour, as a small touch on the icon, in new shades that sit well with the four palettes, the charts and the shadows | 24 Dec |
| Order of work | Everything the app has today gets its design in the Redesign, step by step. A new feature is made first and designed then, in its own phase | 24 Dec |
| Sections | Five buttons, for good: Log, Stats (with records), Timeline with the year goals (its name is still open), Profile (level, badges, account) and Settings. On a laptop, Settings is a small gear beside the others. Profile arrives with the game and the account, so the Redesign builds the other four | 24 Dec |
| Palettes | Four: blue & violet, coral & indigo, green & amber, ink & mint. Each in light and dark | 23 Dec |
| Records | Behind each metric’s card in Stats, with no section of its own | 23 Dec |
| Missing data | A notice on the Log, with no section of its own | 23 Dec |
| Rows | The Log is always rows inside one card per category. The cards or rows setting goes | 23 Dec |
| Font | Inter only | 23 Dec |
| Rating on the Log | Bar, number or buttons, chosen when the metric is made | 23 Dec |
| First screen | The app opens on the Log | 23 Dec |
| Order | Categories keep their order on the Log. Lists stay as a filter above them | 23 Dec |
| Icons | Lucide only | 23 Dec |
| Colour | Never the only sign of anything | 23 Dec |
| Green & amber | Its main colour is a darker green in light and a paler one in dark, so a main button never looks like “Goal met” | 24 Dec, evening |
| Universal | Every target, ideal, unit, period and number of days is the user’s. The app assumes none, and every drawing works for any of them, from the first day | 24 Dec, evening |
| Finished months and weeks in Stats | They keep amber and red. Red is half of the goal or less | 24 Dec, evening |
| A limit already passed | Grey on the Log, with “1 over” | 24 Dec, evening |
| What folds a category | Everything that needs an answer is answered. An optional yes or no, or a +1, counts as no or 0 without a tap, so it never holds the category open. A category with only those folds when all are pressed. Nothing is stored for them | 24 Dec, evening |
| A rating on a phone | A bar as wide as the row, with − and +, and a number that can be typed | 24 Dec, evening |
| Data in the development app | It can go when the model changes. The installed 0.2.0 and its folder are never touched | 24 Dec, evening |
| Start of the day | 4:00 for every user, the default when nothing is stored. Until now only the demo had it | 24 Dec, night |
| Week | It always runs Monday to Sunday. The “Week starts on” setting goes. A goal on set weekdays keeps its stored days | 24 Dec, night |
| First or broken period | The ring is in the palette’s main colour, with no sign, until the goal is met | 24 Dec, night |
| “Jump to a category” | Removed, on a laptop and on a phone | 24 Dec, night |
| An amount with two limits | It starts as a number. The bar is there if its maker chooses it. The 7 and 41 rule is for ratings | 24 Dec, night |
| First drawings | `first-drawings-*.jpg` are approved, without the dotted “Not logged” mark | 24 Dec, night |
| Pressing a ring on the Log | It opens that metric in Stats, around the day open on the Log. See “From the ring to Stats” | 24 Dec, night |
| A month or longer, before anything was missed | Never amber or red while no finished period of the goal was missed. See “A period that is over, in Stats” | 24 Dec, night |
| Amounts in Stats | Capsules in one hue, stronger with more, with a clear step at the goal or limit. A month and a year also show “So far”. See “Amounts that add up” | 25 Dec |
| The goal’s line | Only where the scale is the goal’s, and never where it could disagree with the app’s judgement | 25 Dec |
| Months at a glance | One calendar year, whatever range is picked. Without a goal, a cell fills like water | 25 Dec |
| An open row on the Log | A panel with large controls across its whole width. See “An open row” | 25 Dec |
| Two metrics compared | The second line has a colour of its own in Green & amber and in Ink & mint | 25 Dec |
| Saving an open row | Only “Done” stores. Closing it any other way stores nothing, and says so with “Recover”. See “Saving with Done” | 26 Dec (it was: each change is saved as it is made) |
| “+1” | One pill: the day’s total, which opens the row, and what a press adds. The Undo +1 button goes | 26 Dec |
| A day with nothing logged | One question in the creator, in place of “Required” and “If nothing is logged”. A yes or no can stay blank. See “When nothing is logged” in [`metric-creator.md`](../specs/metric-creator.md) | 26 Dec |
| Levels | A circle that fills like a glass, by one calculation everywhere, and columns from 6 months on. See “Levels” | 26 Dec |
| A year | “12 months” goes and “Year” stays, with a drawing of its own for each kind of metric. See “A year” | 26 Dec |
| Two picked dates | They count every day in them, and ask for that many days’ share of the goal. See “Two picked dates” | 26 Dec |
| A limit that was passed | Its own sign, a “!” in a circle, and never an arrow | 26 Dec |
| How to read a chart | An “i” on four parts of Stats explains the drawing on screen. See “The ‘i’” | 26 Dec |
| Menus | Each says whose it is, a metric’s has the same choices everywhere, and a closed one takes no press. See “Menus” | 27 Dec |
| Dates | One calendar of the app’s own, in every place that asks for a date. See “The calendar” | 27 Dec |
| “None at all” after a slip | The sign of a passed limit, “!” in a circle. An arrow down means only that something is missing | 27 Dec |
| “Stay between”, not met | “−” and “Goal not met”, with no direction, as several weeks can miss on both sides | 27 Dec |
| The seven goals in the creator | Five cards and one sentence. What is stored doesn’t change. See “Goals” in [`metric-creator.md`](../specs/metric-creator.md) | 27 Dec |
| Editing a metric | A card with everything in view, in place of the last step of the creator | 27 Dec |
| Deleting | One question with the name typed (it was: two) | 27 Dec |
| Settings | A short first page, and each long list on a screen of its own, with an address | 27 Dec |
| The system’s questions | Gone: the app asks with its own | 27 Dec |

## Why it came first, and what waits

**Decided 24 December: the Redesign came right after Phase 5, before the other features.** The base was built once, so each new feature is designed in its own phase with the same parts.

- **Waiting would have cost double.** Year goals, quitting, the new charts and the game would each have been built in the old look and then redrawn.
- **Designing everything at once would have been guessing.** Quitting, the new charts and the game have no detailed design yet. The three frames drawn for them only prove that the parts are enough.
- **The risk is a part that doesn’t fit a later screen.** That is why each part is made once, in one place, so a later phase can change it everywhere at the same time.

| Built in the Redesign phase | Later, designed first in its own phase |
| --- | --- |
| Colours, type, shape and every shared part | Year goals: the goals side of Timeline, and its form |
| The bar: Log, Stats, Timeline and Settings, with a place kept for Profile | Phase 6: quitting, with its live counter, milestones and money saved |
| The ring and its calculation | Phase 7: year in pixels, heatmaps, analytics per category, daily score, summaries, PDF report |
| The Log, with its notice and its streak | Phase 8: level, badges and challenges, in Profile; celebrations |
| Stats with everything it has today, and records behind the cards | Phases 9 to 12: account and sign-in, in Profile; sync state, widgets, reminders, support |
| Timeline, Settings, creator, History, delete, welcome |  |

Sketch: first ideas for later phases (quitting, year in pixels, level). They are not part of the Redesign.

Stats is the one section left open on purpose. The Redesign gave it its frame and what it already showed, and Phase 7 adds the new charts.

## The app before the redesign, screen by screen

What the redesign started from. The app had six tabs: Log, Stats, Records, Timeline, Missing data and Settings. It worked, but it was long: at a phone width of 390 px the Log was about 6 screens long, and Stats, Records and Settings about 10 each (demo, 23 December).

**The look:** green graph paper behind everything, IBM Plex for text, a serif for big numbers, sharp corners, and a coloured line on top of each card. It was one of three styles, with seven palettes and nine accents.

| Screen | What it showed | What the redesign changed |
| --- | --- | --- |
| Welcome | The language, 16 templates in 4 groups, “Create your own”, the demo, and importing a copy | The same ways in, with less text |
| Log | The day with arrows and a date, chips to jump to a category, then a card per metric, three across | Rows instead of cards. The control is closed until pressed, instead of always in view |
| Log, under each card | “This week” in words. Only goals of a total or a number of days get a bar | Every goal gets a ring |
| Log, at the end | New metric, Pause everything, Skip this day, and the save status | The same actions, quieter |
| Stats, top | Nine ranges and two dates, the range in words, and the days with nothing logged | Week, Month, Year and All, with arrows |
| Stats, chart | One metric over time by day, week or month, with goal and ideal lines, a second metric, and a table | One main chart in the new drawing |
| Stats, cards | A card per metric: figure, status, change against the period before, small trend, goal bar | The same facts on a calmer card that turns over |
| Stats, below | Months at a glance, By weekday, How your metrics move together, Everything logged | Kept, except the ones under “Still to decide” |
| Records | A card per metric with 3 to 9 records each, for all time or one year | The back of each card in Stats |
| Timeline | A form always open at the top, search, tags, events by month, the month in numbers | The form opens from a button: a sheet on a phone, a side panel on a laptop |
| Missing data | Each day with required answers left, then each day with nothing logged | A notice on the Log that opens |
| Settings | Ten choices of look and reading, then every metric with six buttons, lists, export and import | Four choices, and each long list on its own screen |
| Creator | One dialog with four screens: Name, Answer, Goal, Save | The same four steps, and a card of its own to edit |
| A card’s menu | Edit, History, Skip, Pause, Archive, Delete | The same menu, opened from the row |
| History and Delete | Each change with Undo. Deleting asks two questions | The same content, and one question with the name typed |

Today: the Log, from top to bottom.

Today: Stats, from top to bottom.

Today: Records, the first three of its four pages.

Today: Timeline (first page) and Missing data.

Today: the end of the Timeline.

Today: Settings, from top to bottom.

Today: the four screens for a new metric.

Today: a card’s menu, History, the first delete question, and the welcome screen.

Today, taken on 24 December from main at #213: editing a metric (answer, goal, save), pausing a category, a skipped metric with its Undo message, and the foot of the Log.

Today: the Log and Stats in dark.

Today: the Log, Stats and Settings at phone width.

## Every screen, as first drawn

The names in the last column are the frames in the sketch. The data in them is made up, and none of them works: they are drawings.

| Screen | What it shows | In the sketch |
| --- | --- | --- |
| Log | The streak, the lists, then one card per category with a row per metric | Log |
| Answering | The control opens inside the row | Adding hours; How each metric is answered |
| Days to fill in | A notice on the Log that opens in two parts, as the code already tells them apart: days with a required answer missing, and days with nothing logged at all, when the user wasn’t there | Missing days |
| Stats | Main chart, a card per metric, what moves together, by weekday | Stats |
| Records | The back of a card: two records. “All 9” widens it, “Chart it” sends the metric to the main chart | Records, opened |
| Timeline | Months, events with tags, the month in numbers. See “Timeline” | `session-3b/timeline.jpg` |
| Timeline, the goals side | A card per year goal, its progress and the mark of an even pace. Built in the Year goals phase | Goals |
| Profile | Level, badges, challenges and, later, the account. Designed with them, in Phases 8 and 9 | Later |
| Settings | Colours, light or dark, text size, language, then a line for each long list. See “Settings” | `session-3b/settings.jpg`, `settings-lists.jpg` |
| New metric, and Edit | Four steps to make one, and a card to edit it. See “The creator, and the card that edits” | `session-3b/creator-*.jpg` |
| History | Each change, before and after, with Undo | `session-3b/history-delete-pause.jpg` |
| Delete and archive | One question: what goes, and the name typed. Archiving is done at once, with Undo | `session-3b/history-delete-pause.jpg` |
| Welcome | Templates, your own metric, the demo, a copy, the language | The first time |

![The five sections on a phone in dark: Log, Stats, Timeline, Goals and Settings](../specs/design/phone-dark.jpg)

Sketch: the sections on a phone, dark. The bar will have five buttons, Log, Stats, Timeline, Profile and Settings, and the streak will say “Days you logged something”.

![The same five sections on a phone in light](../specs/design/phone-light.jpg)

Sketch: the same sections in light.

![The Log on a laptop in dark and light, in two columns](../specs/design/log-laptop.jpg)

Sketch: the Log on a laptop.

Sketch: Stats on a laptop.

Sketch: Timeline, Goals and Settings on a laptop.

![Adding hours in a row, the records of a metric opened, the missing days, and the streak](../specs/design/log-answering-records-missing-streak.jpg)

Sketch: adding hours, records opened, days to fill in, and the streak.

![History, deleting, archived and the first time screens](../specs/design/history-delete-archived-welcome.jpg)

Sketch: History, deleting, archived, and the first time.

## Stats, part by part, as first planned

| Part | What stays | What is new |
| --- | --- | --- |
| 1. Range | This week, last week, a month, 3 and 6 months, all time, any two dates | Arrows step to the whole week, month or year before, or by the picked days. From “This month”, with its days so far, to the whole month before. The date opens From and To |
| 2. Main chart | One metric or two, by day, week or month | The new drawing, and what fell short of the goal seen at a glance |
| 3. Every metric in this range | One card per metric, for the range picked | A tap turns the card to its records, and it stays turned |
| 4. Months at a glance | Each metric, month by month | One calendar year. A sign and a colour with a goal, water without one. It no longer depends on the range |
| 5. By weekday | The average of each day of the week | The chance of each day, in percent, in one sentence and seven bars |
| 6. How your metrics move together | Pairs, same day or next day, with the honest warnings | The strongest links on one side; on the other, any two metrics you choose, in plain words |

**“Everything logged in this range” goes.** It is a very wide table that nobody reads. What it was useful for stays elsewhere: “Show as table” under the main chart, opening a day from the chart, and the export with every value.

## The ring, before it was built

“Far behind” is new: the sketch had five states and no difference between a little late and very late. The limit of half the pace is a first value, kept in one place in the code, to adjust after real use.

**What exists in the code:** the final judgement of every kind of goal (`metrics/goals.ts`) and the “none at all” slips (`metrics/slips.ts`). **What is missing:** the pace, the two “behind” states, and a fill for each kind. Today the Log draws a bar only for totals and numbers of days.

Important and Ideal share a star today and mean different things. Ideal keeps the star, and Important gets `pin`. The signs ↑ ↓ ⇊ of the ring become `arrow-up`, `arrow-down` and `chevrons-down`.

The app’s own logo (a line of days rising to today’s dot) is not from Lucide. The redesign can keep it or draw it again in the new colours.

## Everything the app has today, and where it goes

This is the safety list: a feature may only disappear if it is under “Deleted”. **Built** names the step that built it; the same list, feature by feature and ticked, is in [`docs/plans/redesign.md`](redesign.md). “Today” is the app of 24 December, before the redesign.

### Deleted

- **Settings:** style, light palette, dark palette, accent, cards or rows, and font, with their words in both languages and their tests.
- **Styles:** Field Notes, Graphite and Daylight, with the texture `contours.svg`, the graph paper and the hatching.
- **Palettes:** Cream, Sand, Midnight, Espresso and Plum.
- **Accents:** all nine.
- **Fonts:** Geist, Geist Mono, IBM Plex Sans, IBM Plex Mono, Newsreader and Plus Jakarta Sans, with their licence files. Inter stays.
- **Tests of the 21 looks:** they become 8, four palettes in light and dark.
- **The coloured line** on top of each metric’s card.
- **“Everything logged in this range”**, the wide table at the end of Stats. “Show as table” under the main chart stays.
- **“Week starts on”**, the setting, with its words. The week always runs Monday to Sunday.
- **“Jump to a category”**, the chips at the top of the Log, on a laptop and on a phone.
- **“12 months”**, the range, since “Year” stays (26 Dec).
- **The Undo +1 button** of a row, since the total takes back a press too many (26 Dec).

If a step seems to need another deletion, Claude Code stops and asks Tiago.

### Moved

- **Records** goes to the back of each card in Stats.
- **Missing data** goes to the notice on the Log.
- **Days fully logged in a row** stays as a record. The streak on the Log is a new count beside it.

### Still to decide

All three are decided.

| Today | Proposal |
| --- | --- |
| Months at a glance | Decided 24 Dec: it stays, for the whole year |
| From and To dates | Decided 24 Dec: they stay, behind the date |
| Jump to a category | Decided 24 Dec: it goes, on a laptop and on a phone |

### Stats

| Today | Where it goes | State |
| --- | --- | --- |
| Chart over time, 7-day average, goal and ideal lines, events | Main chart | Built in R.5b |
| Week, Month, Year, All, with arrows and a date | Main chart | Built in R.5b; the two dates in S3b.5 |
| Last 3 and 6 months | Main chart, beside Week, Month, Year and All, all in view | Built in R.5b. “12 months” went in S3a.8a |
| Group by day, week or month | Its own choice, beside the range | Built in R.5b |
| Compare two metrics | “Compare with…”, beside the metric | Built in R.5b |
| Explain this pair | Below the comparison | Built in R.5b; the pair itself in S2.11b |
| Lowest and highest day as a band, weekends shaded | Main chart, by week or month | Built in R.5b |
| Reading one day: value, average, skipped, paused, left blank | Tap the chart | Built in R.5b |
| A metric measured another way before: the mark and “show those days” | Main chart | Built in R.5b |
| Show as table, with a way to edit each day | Behind “Show as table” | Built in R.5b |
| Card per metric: figure, goal, small chart | Cards | Built in R.5c; amounts in S2.8b |
| Change against the period before | On the card and under the main number | Built in R.5b and R.5c |
| Periods met: “3 of 4 weeks” | On the card | Built in R.5c |
| Days with nothing logged, and how many were skipped | One quiet line under the main chart | Built in R.5b |
| What moves together, same day or the day after | How your metrics move together | Built in S2.11a |
| All pairs, the grid | “All pairs” in the same part | Built in S2.11a |
| One pair in detail: dots, how sure, what it could mean, the checks for weekends and drift | Tap a pair | Built in S2.11b, the checks under “What it could mean” |
| By weekday | By weekday | Built in S2.10 |
| The sentences under By weekday | The sentence above the bars, and the list beside them | Built in S2.10 |
| Archived metrics | Their own cards, last, with the word | Built in R.5c |

### Records

| Today | Where it goes | State |
| --- | --- | --- |
| Best and worst day, week and month; days in a row; periods at the goal and the ideal | The back of each card, then “All 9” | Built in R.5c |
| Slips, last time, days without, days by level, steadiest week, most in a week or month | “All 9”, by kind of metric | Built in R.5c |
| Records of one year or of all time | A choice on the opened card | Built in R.5c |
| Days fully logged in a row | A card called Logging in Stats | Built in R.5c |

### Log and missing days

| Today | Where it goes | State |
| --- | --- | --- |
| Any past day, arrows and date | Top of the Log | Built in R.4d; the calendar in S3b.4 |
| Lists | Chips above the categories | Built in R.4d |
| “Morning hides 2 still to answer”, Show all | Under the chips | Built in R.4d |
| Important metrics first, with their mark | In the row | Built in R.4c |
| Each card’s menu: Edit, History, Skip, Pause, Archive, Delete | Tap the metric’s name; the same menu | Built in R.4c; one list of choices everywhere in S3b.2 |
| Pause a category or everything; Resume | The category’s menu, and the foot of the Log | Built in R.4d and S3b.12 |
| Skip this day, ask for it again | Foot of the Log | Built in R.4d |
| “Next: Journal”, after a habit | Under the row just answered | Built in R.4d |
| Delete this day | The day’s menu at the top | Built in R.4d |
| Typing the total of a +1 metric | Press the total | Built in R.4c |
| Hints: taps still being saved, kept from another day, outside its limits | In the row | Built in R.4c. Undo +1 is the total of the pill since session 3a |
| Saved, not saved, Retry | Foot of the Log, or the top bar on a laptop | Built in R.4d |
| Days to fill in, Skip, Skip all, Nothing to add | The notice on the Log | Built in R.4d |
| Skipped days, to ask for them again | At the end of the opened notice | Built in R.4d |

### Timeline, Settings and the rest

| Today | Where it goes | State |
| --- | --- | --- |
| Events, tags, search, the month in numbers | Timeline | Built in S3b.10 |
| Editing and deleting an event | The event’s “⋯”, and the form | Built in S3b.10 |
| Light or dark, text size, language | Settings, the first page | Built in S3b.11a |
| Metrics and categories: order by dragging or Move up and Move down, colour, rename, pause, archive | Settings → Metrics and categories; a category’s own menu on the Log | Built in S3b.11b and S3b.2 |
| Lists: make, order, delete | Settings → Lists | Built in S3b.11b |
| Paused metrics | Settings → Paused, and their rows on the Log | Built in S3b.11b |
| Archived and deleted, with Restore and the day each is erased | Settings → Archived, Settings → Deleted | Built in S3b.11b |
| Export and import | Settings → Export, Settings → Import | Built in S3b.11a |
| Creating a metric, its goals and its icon | New metric, 4 steps | Built in S3b.7 to S3b.9a |
| Editing a metric, and what it changes in the past | The card that edits, with “Before saving” | Built in S3b.9b |
| The line “this is a demo” with “Start my own” | Above every section | Built in R.4e; its question in S3b.6 |
| History and Undo | History | Built in S3b.12 |
| Deleting, “Archive instead” | One question, with the name typed | Built in S3b.12 |
| Colour for each metric | Everywhere | Built in R.2: the icon, in the category’s colour or the metric’s own |

## What the code needed

Most of the redesign was drawing. The calculations behind the charts, records, goals and missing days existed and stayed. Four pieces needed new logic or new data, and all four are built:

| Piece | Where it is |
| --- | --- |
| The ring: its fill, pace and state for any goal on any day | `metrics/ring.ts`, with no screen in it, and a test per kind of goal |
| The streak | `log/streak.ts`, on one small row per day on which the user logged something (`logged_days`, ADR 0021) |
| How a rating or amount is answered: bar, number or buttons | `metrics/control.ts`, saved with the metric |
| The palette: one setting with four values | ADR 0020 |

- **The streak needed a row** because the app stores which day a value belongs to, not on which day you wrote it. ADR 0013 forbids working out a day from the time a row was created. It couldn’t reuse the whole-day mark in `day_marks`: that row’s id allows only one mark per day, and “skipped” already uses it.
- **Real data stays in the installed app until 0.7.0.** During the rebuild, a new version of the model refuses an older database instead of converting it. Anything logged in the development app is lost at such a step.
- **Speed:** each session measured the page before and after, with 23 and with 200 metrics. The tables are at the end of [`docs/plans/redesign.md`](redesign.md). The back of a card is drawn only when it is turned.

It was built in four sessions of Claude Code, with Tiago’s check between them: the base, the Log and half of Stats (1), the rest of Stats (2), saving with “Done”, a day with nothing logged, the year and the levels (3a), and the menus, the calendar, the creator, Timeline, Settings, History and movement (3b).

## Conflicts, open questions and what was missing

### Conflicts found between the sources

| Conflict | Proposal |
| --- | --- |
| Green & amber’s second colour is the same as “Behind” in light (`#A86400`), and almost the same in dark | Keep it: the second colour only shows as the faint bottom of a chart’s shadow (3%), so the two are never mistaken. Ideal is black or white here, not amber |
| Blue & violet’s second colour is the same as “Ideal” in dark (`#A88BFF`), and close in light | Settled: Ideal takes the palette’s second colour on purpose |
| Coral’s main colour in light is close to “Not reached” | This is the one that matters: a main button would look like an alarm. In this palette only, the red becomes crimson (#9B1040 light, #FF5C93 dark) |
| “Going well” in light has a contrast of 2.6:1 against the ring’s empty track | Settled 24 Dec: darkened to #36895A, 3.15:1 against the track and 4.3:1 against the card |
| The sketch deletes with one sheet and “Keep it”. ADR 0019 asks two questions and makes “Archive instead” stand out | Settled 27 Dec: one question, with the name typed and “Archive instead” standing out (ADR 0025, built in S3b.12) |
| The sketch’s templates bring goals and use other groups. The built ones never set a goal | Keep the built ones |
| The sketch’s welcome picks several templates at once. Today one opens the creator | Keep today’s way, and add the two missing buttons: “Create your own” and “Import a copy” |
| The sketch uses `square-pen` for Log, `pencil` for Edit, a calendar for Timeline and `languages` for Language | Follow the icon list |
| Important and Ideal share a star | The star is for Ideal, and `pin` for Important |
| The sketch’s creator has no colour, no limits, no “If nothing is logged” and no way to edit the levels | Add them: the app has them today |
| Stats cards say “this week” under a chart of December | The range rules both |
| Water’s ring is closed on a Wednesday, though its goal is an average | It can only close when the week ends |
| The sketch is only in English | Check every drawing with Spanish words |

### Open questions

**Proposals in use.** Since the evening of 24 December, every open question below is built as its proposal says, and Tiago corrects it when he checks. The same goes for these gaps, found while preparing session 1:

| Gap | Built as |
| --- | --- |
| Undoing the only thing logged today | That day stops counting for the streak |
| Start of the logging streak | It counts from the first day with this version; the demo gets made-up days |
| Quick values of an hours metric | The four values logged most often in the last 30 days, from low to high; none until there are three different ones |
| Two columns on a laptop | Categories in order, one to the left and one to the right. Folding one never moves another to the other column |
| The mark of the app | The same drawing, with the line in the main colour. The icon file doesn’t change |
| Where the palette is kept | On each device, like light or dark today |
| The first look of a new user | Blue & violet, light or dark as the system |
| A past day opened on the Log | Its ring shows that day’s week as it stands now; a finished week shows how it ended |
| A metric that started inside a week, a month or a year | Its first period is never amber, red or grey. See “The first period, and any broken one” |
| Changing how a rating is answered | It keeps every value, and isn’t a new version of the metric |
| The five kinds of metric with a first drawing | Built as drawn, without the dotted “Not logged” mark: levels, “none at all”, a band, days not asked for, monthly goals |
| The button at the end of a row | One button for every metric, whatever it measures: grey, with the plus in the main colour. Its words come from how the metric is answered, and a one-tap button says what it adds, as the user set it: “+1”, “+0.25 L”, “+30 min” |
| The “This week” card beside the streak, only in the sketch | Kept on a laptop: how many goals are in each state. Not on a phone, where the Log is already long |
| The count beside a category’s name | Only the metrics that wait for an answer: required ones, and optional ones with no default. A category where nothing waits shows no count. It folds once the open row closes, never under a finger |
| “Reach” and “Number of days”, two goals that look alike in the creator | Settled 27 Dec: “Get to” and “Stay under”, each counted each day, in total, on average or by days, in place of the seven. What is stored doesn’t change |
| A goal for a metric made from a template | It exists: the creator’s step “3 Goal” is one press away. Nothing new |

From this round:

- [x] Is “Far behind” right as the sixth state, at less than half of the pace? The proposal: yes, and adjust it after two weeks of use.

  Decided 24 Dec 2026: yes, in red.
- [x] Does filling in yesterday repair the streak? The proposal: no, it counts the day you did the logging.

  Decided 24 Dec 2026: no. Only that day’s log, on that same day, counts.
- [ ] Does a trip or an illness break the streak? The proposal: with “Pause everything” on, those days neither add nor break.
- [x] Which colour does Ideal get, and does each palette adjust a goal colour that is too close to its own? The proposal: violet in all four, and a crimson red (#9B1040 light, #FF5C93 dark) in Coral & indigo.

  Decided 24 Dec 2026: Ideal takes each palette’s second colour, except black or white in Green & amber. Crimson in Coral & indigo: yes.
- [ ] Does a long streak get one day of grace a month? The proposal: no, start with the plain rule and look at it after real use.
- [x] Which of today’s charts stay in view in Stats, and which go behind a tap? Every one of them stays in the app until Tiago says otherwise.

  Decided 24 Dec 2026: all of them stay in view, in today’s order, except “Everything logged in this range”, which goes.
- [x] Do By weekday and How your metrics move together keep a range of their own? The proposal: yes, all time at first.

  Decided 25 Dec 2026: yes, 3 months, 6 months or all, starting at all.
- [x] Can a range go from one Timeline event to another? The proposal: yes.

  Decided 27 Dec 2026: yes, from the last 3 events or from the whole list.

From the design of 23 December and the work on Stats:

- [x] Does each metric keep a colour of its own? The proposal: the colour marks the category, and a metric’s own colour shows only when two are compared. The 8 colours then need new shades.

  Decided 24 Dec 2026: each category keeps its colour, as a small touch on the icon, in new shades. They are under “The colour of each category”, for Tiago to approve in step R.2.
- [ ] Is a high mood a record? The proposal: “your happiest day” for moods and “best day” for the rest.
- [ ] Does a new user start with blue & violet and the system’s light or dark? The proposal: yes.
- [x] Is “Not reached” red or grey? It is red now. Grey would be gentler, and would separate a closed week from “Far behind”, which you can still change.

  Decided 24 Dec 2026: grey.
- [x] Where do paused metrics show? The proposal: in their row, dimmed, with “Resume”.

  Decided 27 Dec 2026: there, and in a screen of Settings, each with the day it comes back.
- [x] When you study twice in a day, does “Add” replace the total or add to it? The proposal: add for study and exercise, replace for sleep and phone, chosen when the metric is made.

  Decided 24 Dec 2026: neither. There is one total per day, and you raise it or type it.
- [ ] Which streak does the game use in step 8.3? The proposal: “Days fully logged in a row”.
- [x] Is the calendar the right picture for yes or no metrics, cups and other totals, with the line by week? The proposal: yes, and the monthly calendar of step 7.2 then comes with the Redesign.

  Decided 24 Dec 2026: yes, with a dot per day.
- [ ] What is the section with events and year goals called? The proposal: Timeline, with “Events” and “Goals” inside.

  24 Dec 2026: left for the Year goals phase. Until then the button says Timeline.
- [x] What does Profile show before Phase 8 brings the level and the badges? The proposal: its button waits until then, and the bar starts with Log, Stats, Timeline and Settings.

  Decided 24 Dec 2026: nothing yet. Profile is made and designed with the game and the account.
- [x] For a “none at all” goal, such as alcohol, what stands out in the calendar: the clean days or the slips? The proposal: the clean days, joined by the band, with each slip as a quiet mark. The app already forgives a single slip.

  Decided 24 Dec 2026: the clean days, when there is that goal. Without a goal, the calendar only shows when and how much. Since 26 Dec a clean day is an empty ring, and the slip is what fills.
- [x] How does a level show in the calendar, such as Bad, OK or Good? The proposal: the same dot, fuller with each level, and the word when you point at it.

  Decided 26 Dec 2026: a circle that fills like a glass, empty at the first level.
- [x] Does a category fold on the Log once everything in it is answered? The proposal: yes, to one line with “4 of 4”, and a press opens it again.

  Decided 24 Dec 2026: yes.
- [ ] Does a small category fold too, one with a single metric? The proposal: yes, all fold the same way, and only today’s Log does it, never a past day you open to correct.
- [x] On the Log, does a metric with no goal show seven small dots in the place of the ring, or a small line as on the Stats cards? The proposal: dots for yes or no, counts and levels; a line for ratings, hours and weight.
- [x] In a calendar of “none at all”, is a slip amber, or quieter, only an empty ring? The proposal: amber, the colour of “Behind”, and never red.

  Decided 26 Dec 2026: amber and filled, and the clean day is the empty ring.
- [x] Do “Jump to a category” chips stay on the Log, now that finished categories fold? The proposal: delete them on a laptop and try the phone without them.

  Decided 24 Dec 2026: they go everywhere.
- [ ] Up to how many values does a rating start with the bar? This document says 21, and Number above that. Since 24 December the templates Mood, Energy and Stress have 37 (1 to 10 in steps of 0.25), and Tiago wants them with a bar. The proposal: the bar up to 41 values. Built so in S2.6a.

### Left to draw

Only what later phases bring: Profile, Timeline’s switch between events and goals, quitting, the new charts, the game. Each is drawn just before it is built.

### What the first design didn’t show

Found on 24 December by opening the app of that day (`main` at #213) on its demo and going through every section, menu and dialog. The working sketch of Stats has 10 metrics, all with weekly goals; the demo has 23, with every kind of answer and goal. All of it is built since, but for Profile.

| Where | What was missing | What it became |
| --- | --- | --- |
| Stats | Metrics with levels: sleep quality, alcohol, anger | First drawing below. Then a circle that fills like a glass, and columns from 6 months on. See “Levels” |
| Stats | “None at all” goals, with slips and their streak | First drawing below. With the goal, a clean day is an empty ring and a slip fills in amber; with no goal, when it happened and how much |
| Stats | “Stay between”: weight from 70 to 75 kg | First drawing below. A soft band across the chart instead of a line |
| Stats | Days a goal doesn’t ask for: Monday, Wednesday and Friday, or every 14 days | First drawing below. Those days get a faint line, never a “no” |
| Stats | Monthly and yearly goals: steps on average each month | First drawing below. The sign is judged by month, and the card says “1 of 2 months” |
| Stats | Days with nothing logged, skipped and paused days, a metric measured another way before, archived metrics, the table | Marks for paused and skipped: first drawing below. A day with no value has no mark. The days with nothing logged are one quiet line under the chart, and the table is behind a button |
| Log | A paused or skipped row, “Ask again”, “Next: Journal”, a value kept from another day, a value outside its limits | One line under the row’s name, never two |
| Log | “Morning hides 2 still to answer”, delete the whole day, “Not saved, retry” | The day’s own menu, and one message at the foot |
| Log | The slider’s number keeps the decimals of its step (7.00, 7.25) in a box of fixed width, so nothing beside it moves (#217) | Kept in the bar, and in every number that changes under a finger |
| Log | “This week” goes from one line to two when its average gains a decimal, so on a laptop a card with an ideal grows by 19 px | The row’s line goes on to a second one instead of losing words. While a row is open its room is kept, so nothing moves (25 Dec, it was: never wraps) |
| Dialogs | Pause from one day to another, for a metric, a category or everything | A sheet with four lengths, or two dates |
| Dialogs | Editing a metric: from which day it applies, what changes, the past judged again | A card with “Before saving” |
| Creator | The Step of an amount, new on 24 December (#215), Decimals that rise to fit it, and a step written as a time (0:15) | In “Limits and step”, with the decimals beside the unit |
| Timeline | The form of an event, new and edit | A sheet on a phone, a side panel on a laptop |
| Settings | 23 metrics with six buttons each, categories, lists, archived and deleted | One menu per row, and each long list on its own screen |
| Everywhere | The message with Undo, the demo line, “already open in another window”, a card that couldn’t be drawn | One part, the message, in four tones |
| Profile | Everything: nothing exists today | Waits for the game and the account, Phases 8 and 9 |

The first five rows changed how a chart works, so they had a drawing first, approved on 24 December without the dotted “Not logged” mark.

![Eight first drawings in dark: levels, alcohol with and without a goal, days not asked for, a band for weight, a monthly goal, paused and skipped days, and a folded category](../specs/design/first-drawings-dark.jpg)

First drawings of what the working sketch lacks, dark. The data is made up.

![The same eight first drawings in light](../specs/design/first-drawings-light.jpg)

The same drawings in light.

What the drawings follow, from the rules of the app:

- **Levels:** the outer ring means “answered”, so the lowest level, an empty circle, is never taken for an empty day.
- **“None at all”:** the big number is the days since the last slip. The streak keeps its own rule: one slip alone doesn’t break it, a second within 7 days or a third within 30 does, unless the goal is strict.
- **The same metric with no goal** has no green, no amber and no word such as “slip”.
- **A value kept from another day,** such as weight, is a dotted end of the line, because it was shown and not measured.
- **Paused and skipped** never look like a “no”.
- **A day with no value** has no mark at all, unlike in these drawings.

### What can still improve

- **The Log is still long on a phone.** 17 metrics take about 1,900 px, a little over two screens. Folding a finished category helps as the day goes on, but not in the morning.
- **Green & amber gives a brownish shadow in light mode.** Try a lighter amber for the shadow only; the palette keeps its two colours.
- **Real devices.** Corners, the turning card and the bottom bar have only been tried in a browser at a phone’s size, with its own touch. An Android phone and an iPhone come with the mobile app.
- **200 metrics:** measured at the end of each session; the grid of all pairs is the one part that takes seconds.

## How the design got here

So the next chat doesn’t go back to something already tried.

1. **22 and 23 December:** one look instead of 21 combinations. The design, the first sketch of 43 frames and the icon list were made.
2. **24 December, around noon:** everything was joined in this document, and the screens of today’s app were compared with it, one by one.
3. **24 December, afternoon:** Stats became a working sketch, corrected with Tiago several times. Today’s app was opened again to find what the design still lacked.

| Topic | What was tried | Why it changed | Now |
| --- | --- | --- | --- |
| Goal states | Five states, with “Not reached” in red | Red has to push you to act, and a closed week can’t be changed | Six: “Far behind” in red, “Not reached” in grey |
| Colour of the ideal | Black and white, violet for all, or the palette’s second colour | It should follow the palette, but amber already means “Behind” | The palette’s second colour; black or white in Green & amber |
| Streak on the Log | Opening the app was enough | It has to build a daily habit | One thing logged, for that day, on that day. Filling in the past never repairs it |
| The days on the main chart | A dot for each day on the line | It didn’t look clean, as if small dots were stuck on | A soft shape behind, and a line that is pale below the goal |
| Yes or no, and cups | Bars by week; then a calendar of squares; then a line by week or month | The bars didn’t convince, least of all for yes or no, and a line hid how much each week had | A dot per day for yes or no; capsules from zero for what adds up |
| Turned cards | Turning one turned the last one back | Two records are often read together | They stay turned |
| Months at a glance | Pale colours, and empty cells without a goal | Too light to read at a glance, and too empty | Strong colours, and water where there is no goal |
| What moves together | One list and a cloud of dots | Hard to understand, and no free choice | Two groups, any two metrics, three drawings, and axes that explain themselves |
| By weekday | Seven bars | Liked from the start, and asked for a bit more | The same bars in a 100% column; pressing one opens that day |
| The bar | Stats, Timeline, Log, Settings, with Goals as a fifth | Events and year goals belong together, and the game needs a home | Log, Stats, Timeline, Settings now; Profile later |
| Shadows | Almost flat, and none in dark | Correct but plain | Deeper, with a soft glow of the palette |
| Colour of the metrics | Only the palette’s colour | Each category should keep its own | A small touch on the icon |

Replaced: the first five states of the ring, and the three options for the ideal’s colour that Tiago chose from.

Replaced: the main chart with a dot per day and with bars (top), and the calendar of squares (bottom).

## Sources

The design, the first sketch, the icon list and the PDF are joined here and can be kept as an archive. From now on, changes to the design go in this document and in the working sketch only.

| Source | What it gave |
| --- | --- |
| Design of the new look, 23 December | Colours, type, screens, parts, movement, the safety list |
| Sketch, 43 frames | The drawings, without any working logic |
| Working sketch of Stats, 24 December | The new shadows, the charts, and how each part of Stats answers |
| Icon list | Every interface icon, metric icon and template |
| PDF of today’s screens, 26 pages | What the app looks like today |
| Engineering plan | Phases, steps and rules. Not joined here: it stays the plan |
| The repository `life-stats` | What the code does today |
