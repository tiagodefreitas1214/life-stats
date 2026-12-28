# Life Stats: the redesign in one document

The design of the Redesign phase, 24 December 2026, with the last decisions of that night. This file is the one to build
from; what is built and what isn't is in [`docs/plans/redesign.md`](../plans/redesign.md).

- **The engineering plan, the sketches and the icon list** it names are private documents. Everything needed is in this file and in `design/`.
- **Pictures** are in `design/`. The ones of today's app aren't copied: open it on the demo.
- **Sketches** are in `design/sketch/`, as code to read for exact sizes and colours (see its README).
- **Session 2’s pictures and sketches** are in [`design/session-2/`](design/session-2/README.md), approved on 25 December. They are newer: where one of them shows a part, it wins over an older picture.
- **Session 3a’s pictures and sketches** are in [`design/session-3/`](design/session-3/README.md), approved on 26 December. They win over every older picture, and [`explanations.md`](design/session-3/explanations.md) wins over the words in them.
- **Session 3b’s pictures and sketches** are in [`design/session-3b/`](design/session-3b/README.md), approved on 27 December: the calendar, the menus, the creator, Timeline, Settings, History, deleting and pausing. They win over every older picture.
- **Every number, name, unit and goal in a picture is an example.** The user chooses all of them.
- **The text wins over any picture or sketch.** Some were drawn before the last decisions: the old green of Green & amber, the bar with Goals, bars over time, dots on a line, stairs for levels, “Days you opened Life Stats”.

Life Stats gets one calm look with four palettes: the app opens on the Log, every goal shows as a ring, and records sit behind each metric’s card in Stats. This is the one document to read before building the Redesign phase. It joins the design of 23 December, the 43 frames of the first sketch, the working sketch of Stats, the icon list and the screens of the app as it is today.

**Status:** the base is approved, and [ADR 0020](../adr/0020-one-look-four-palettes.md) replaces the part of ADR 0003 that kept the three styles, the palettes and the accents. The rest is drawn step by step, each part just before it is built.

- **Goal:** the app is understood without thinking, and logging a day takes less effort than today.
- **Function first:** the engineering plan says how each part works, and the design only shows it better. No drawing changes a rule; if a drawing needs one, the plan changes first.
- **Fluid:** the sections are always in view, and nothing makes you wait for the next tap.
- **Clear:** one glance says how each goal is going, by colour, sign and word together.
- **Beautiful charts:** they are what sets Life Stats apart, so they get the most care.
- **Honest:** a chart never draws something that wasn’t logged, and a missed goal is never shown as a personal failure.
- **The same everywhere:** phone and laptop use the same parts. Only the number of columns changes.

**If two sources disagree:** the decisions below win over the rest of this document, this document wins over the sketch, and the repository is right about what exists today. The engineering plan stays the place for phases, steps and rules.

## Start here, if you are the chat that builds it

Phase 5 was closed on 24 December 2026, so the Redesign can start. It is almost a complete change of look, and no change of rules: what the app does today stays, except what “Deleted” lists.

| Open | What it is for |
| --- | --- |
| Engineering plan | The phase “Redesign”, its steps R.1 to R.8, and every rule. The plan decides how a part works |
| Working sketch of Stats | Every button works, on a laptop and on a phone. Its numbers for colours, shadows, sizes and times are the ones to copy |
| First sketch, 43 frames | Every other section, as drawings without logic. Where it disagrees with this document, this document wins |
| Icon list and the 65 metric icons | Pictures of each icon with its name |
| [The repository](https://github.com/tiagodefreitas1214/life-stats) | What exists today. `npm run dev` in `web/` opens it on the demo |

**Where each part stands**

| Part | State |
| --- | --- |
| Colours, type, shape, shadows, the ring, icons, movement | Decided, with their numbers here |
| Stats | Designed, and working in the sketch. The kinds of metric the sketch lacks have a first drawing below |
| Log, Timeline, Settings, creator, History, delete, welcome | Drawn in the first sketch, before the new shadows and the category colours. Each needs a pass with the new look, and the states listed under “What today’s app does and the new design doesn’t show yet” |
| Profile, year goals, quitting, the new charts, the game | Not now. Each is made first and designed in its own phase |

**How to work**

1. **Function first.** Before drawing or asking, look up how the part works in the plan and in the code. The design only shows it better.
2. **Step by step, never everything at once.** One step of the plan, shown to Tiago, then the next.
3. **For each screen:** open today’s version, put it beside its drawing, list what the drawing lacks, draw that, and only then build it.
4. **Show it before moving on,** in light and dark, on a phone and on a laptop, in the four palettes.
5. **Ask everything at once,** with a proposal for each question, and only what the plan doesn’t answer.
6. **The rules of `CLAUDE.md` hold:** a short plan and Tiago’s OK before code, tests in every pull request, an ADR for each big decision, and never his real data. Use the demo.
7. **Language:** Tiago writes in Spanish and gets his answers in Spanish. Documents, code and commits are in English.

**The first three things to do**

1. Read this document whole, then the plan’s Redesign phase, then try the working sketch.
2. Go through “Open questions” and settle the ones that touch the base: colours, parts and data.
3. Close R.1: copy this text to `docs/specs/design.md`, write the ADR, and start R.2 with the colours.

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
| A day with nothing logged | One question in the creator, in place of “Required” and “If nothing is logged”. A yes or no can stay blank. See “When nothing is logged” in [`metric-creator.md`](metric-creator.md) | 26 Dec |
| Levels | A circle that fills like a glass, by one calculation everywhere, and columns from 6 months on. See “Levels” | 26 Dec |
| A year | “12 months” goes and “Year” stays, with a drawing of its own for each kind of metric. See “A year” | 26 Dec |
| Two picked dates | They count every day in them, and ask for that many days’ share of the goal. See “Two picked dates” | 26 Dec |
| A limit that was passed | Its own sign, a “!” in a circle, and never an arrow | 26 Dec |
| How to read a chart | An “i” on four parts of Stats explains the drawing on screen. See “The ‘i’” | 26 Dec |
| Menus | Each says whose it is, a metric’s has the same choices everywhere, and a closed one takes no press. See “Menus” | 27 Dec |
| Dates | One calendar of the app’s own, in every place that asks for a date. See “The calendar” | 27 Dec |
| “None at all” after a slip | The sign of a passed limit, “!” in a circle. An arrow down means only that something is missing | 27 Dec |
| “Stay between”, not met | “−” and “Goal not met”, with no direction, as several weeks can miss on both sides | 27 Dec |
| The seven goals in the creator | Five cards and one sentence. What is stored doesn’t change. See “Goals” in [`metric-creator.md`](metric-creator.md) | 27 Dec |
| Editing a metric | A card with everything in view, in place of the last step of the creator | 27 Dec |
| Deleting | One question with the name typed (it was: two) | 27 Dec |
| Settings | A short first page, and each long list on a screen of its own, with an address | 27 Dec |
| The system’s questions | Gone: the app asks with its own | 27 Dec |

## When to build it, and what waits

**Recommendation: start as soon as Phase 5 is closed, and don’t wait for the other features.** Build the base once, then design each new feature in its own phase with the same parts.

- **Waiting costs double.** Year goals, quitting, the new charts and the game would each be built in today’s look and then redrawn. Today’s look also means 21 combinations to test, against 8 in the new one.
- **Designing everything now would be guessing.** Quitting, the new charts and the game have no detailed design yet. The three frames drawn for them only prove that the parts are enough.
- **The risk is a part that doesn’t fit a later screen.** That is why each part is made once, in one place, so a later phase can change it everywhere at the same time.

| Now, in the Redesign phase | Later, designed first in its own phase |
| --- | --- |
| Colours, type, shape and every shared part | Year goals: the goals side of Timeline, and its form |
| The bar: Log, Stats, Timeline and Settings, with a place kept for Profile | Phase 6: quitting, with its live counter, milestones and money saved |
| The ring and its calculation | Phase 7: year in pixels, heatmaps, analytics per category, daily score, summaries, PDF report |
| The Log, with its notice and its streak | Phase 8: level, badges and challenges, in Profile; celebrations |
| Stats with everything it has today, and records behind the cards | Phases 9 to 12: account and sign-in, in Profile; sync state, widgets, reminders, support |
| Timeline, Settings, creator, History, delete, welcome |  |

*(Not copied here: First ideas for quitting a habit, a year in pixels and the game's level.)*

Sketch: first ideas for later phases (quitting, year in pixels, level). They are not part of the Redesign.

Stats is the one section to leave open on purpose. The Redesign gives it its frame and what it already shows, and Phase 7 adds the new charts.

## The app today, screen by screen

Today the app has six tabs: Log, Stats, Records, Timeline, Missing data and Settings. It works, but it is long: at a phone width of 390 px the Log was about 6 screens long, and Stats, Records and Settings about 10 each (demo, 23 December).

**The look:** green graph paper behind everything, IBM Plex for text, a serif for big numbers, sharp corners, and a coloured line on top of each card. It is one of three styles, with seven palettes and nine accents. The pictures show Field Notes, the style the app was in when they were taken.

| Screen | What it shows | What the redesign changes |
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

*(Not copied here: Two pages of the Log today: cards of metrics in three columns on green graph paper.)*

Today: the Log, from top to bottom.

*(Not copied here: Three pages of Stats today: chart over time, cards per metric, weekday table and correlations.)*

Today: Stats, from top to bottom.

*(Not copied here: Three pages of Records today, one card per metric with its best and worst periods.)*

Today: Records, the first three of its four pages.

*(Not copied here: The Timeline with its form and events, and the Missing data list.)*

Today: Timeline (first page) and Missing data.

*(Not copied here: The end of the Timeline today, with its last two events.)*

Today: the end of the Timeline.

*(Not copied here: Three pages of Settings today: look, metrics, lists and data.)*

Today: Settings, from top to bottom.

*(Not copied here: The four screens of the metric creator today: name, answer, goal and save.)*

Today: the four screens for a new metric.

*(Not copied here: A card's menu, the History dialog, the first delete question and the welcome screen today.)*

Today: a card’s menu, History, the first delete question, and the welcome screen.

*(Not copied here: Editing Sleep in three screens, pausing a category, a skipped metric and the foot of the Log today.)*

Today, taken on 24 December from main at #213: editing a metric (answer, goal, save), pausing a category, a skipped metric with its Undo message, and the foot of the Log.

*(Not copied here: The Log and Stats today in dark mode.)*

Today: the Log and Stats in dark.

*(Not copied here: The Log, Stats and Settings today at phone width.)*

Today: the Log, Stats and Settings at phone width.

## The new look

A palette changes two colours, main and second, and one or two goal colours that depend on them. Everything else stays the same. The rule is WCAG AA: 4.5:1 for text, 3:1 for graphics and outlines. Measured again on 24 December: the main colour is text only on the page and on cards, because on the grey control Blue & violet gives 4.43:1 and Coral & indigo 4.47:1. In light, the glow at the top of the page takes it down to 3.9:1 in the same two palettes, so a text button outside a card uses the text colour, and only its icon the main colour. A goal’s word is always in the text or quiet text colour, and only its sign takes the goal’s colour.

### What keeps it modern

These rules decide every doubt while building. If a screen breaks one, it isn’t finished.

- **One thing stands out on each screen:** the next thing to log, or the number you came to see. The rest is quieter.
- **Colour means something.** The page is neutral, with a very soft glow of the palette at the top. Colour is for the open section, the main action, the data and the goals, and never for decoration.
- **Large numbers, quiet labels.** Size and weight set the order, not boxes or lines.
- **Space separates before a line does.** No textures, no coloured edges, no card inside a card.
- **Everything answers at once.** What can be pressed shows it under the mouse: it rises or lightens, and a small label gives its number and what a press does. A press shows in 120 ms, and the value is saved without a “Save” button.
- **One sheet at a time.** A menu or a dialog never opens on top of another one.
- **Details on demand.** The first view shows the essential. A tap opens the rest in the same place, without leaving the screen.
- **Depth comes from movement.** Cards turn, grow and rise a little under the mouse, and charts stay flat.

### The four palettes

| Palette | Main, light | Second, light | Main, dark | Second, dark |
| --- | --- | --- | --- | --- |
| Blue & violet (first choice) | `#0B6BD3` | `#7A3FE0` | `#4DB2FF` | `#A88BFF` |
| Coral & indigo | `#C23F22` | `#4A4FD0` | `#FF8A66` | `#969BFF` |
| Green & amber | `#14532D` | `#A86400` | `#B7F0CF` | `#FFBE55` |
| Ink & mint | `#1C1C1C` | `#00806A` | `#F1F1F1` | `#38DDB9` |

- **Main** is for the open section, main buttons, the days and the average on charts, and chosen options.
- **Second** fades into the bottom of a chart’s shadow, and marks one single thing: the ideal. In Green & amber it doesn’t mark the ideal either.
- Text on the main colour is `#FFFFFF` in light and `#141416` in dark.

*(Not copied here: The four palettes, each in light and dark, with a small chart and buttons.)*

Sketch: the four palettes in light and dark.

*(Not copied here: The top of Stats in coral and indigo, green and amber, and ink and mint, each in dark and light.)*

Working sketch: Stats in the other three palettes, dark and light. Blue & violet is in the Stats part below.

### The same in every palette

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Page | `#F3F3F6` | `#0B0B0E` | Behind everything |
| Card | `#FFFFFF` | `#1A1A1F` | Every surface that holds content. It fades by a hair from top to bottom: `#FFFFFF` to `#FCFCFE`, `#212127` to `#18181C` |
| Edge | `#E4E4EA` | `#2E2E35` | 1 px round each card, and between rows |
| Control | `#EDEDF2` | `#2A2A31` | Soft buttons and choices |
| Track | `#DCDCE3` | `#383840` | The empty part of rings, bars and sliders |
| Outline | `#83838D` | `#777781` | Fields, empty ticks, switches |
| Text | `#17171A` | `#F4F4F6` | Titles, values, the target line |
| Quiet text | `#5B5B64` | `#A6A6AF` | Hints, dates, axis labels |
| Notice | `#7A4A00` on `#FBF0DC` | `#FFD08A` on `#2B2417` | Days to fill in |

These are the values of the working sketch, a touch deeper than the first ones, for the new shadows. Quiet text has a contrast of 5.7:1 or more on every one of these surfaces, and outlines 3.2:1 or more.

### The colour of each category

Each category keeps its colour, as today, in shades drawn again for the new look. It is a small touch: the metric’s icon and the dot beside the category’s name. The buttons, the charts and the open section use the palette, and the ring uses the goal colours.

| Name in the code | Light | Dark | Who has it |
| --- | --- | --- | --- |
| `blue` | `#2B6CD9` | `#74A9FF` | First category (Mind & learning in the demo) |
| `orange` | `#C2540A` | `#FF9B63` | Second (Body & health) |
| `green` | `#55800F` | `#A6CF5C` | Third (Home) |
| `violet` | `#7A4BD6` | `#B69CFF` | Fourth (Mood) |
| `pink` | `#C0368A` | `#FF8CC6` | Fifth |
| `teal` | `#0B7F8C` | `#4FCBD6` | By choice |
| `red` | `#CF3F5E` | `#FF8A9A` | By choice; a rose, so it isn’t taken for “Far behind” |
| `gold` | `#87700A` | `#DCC94F` | By choice; more yellow than “Behind” |

- **They were measured:** 3.9:1 or more on the page, the card and the control in light, and 6:1 or more in dark. The rule asks for 3:1.
- **They don’t change with the palette,** so a category is always the same colour. They were checked beside the four palettes.
- **The names stay,** so nothing stored changes: only the shades in `style.css`. The comment in `colors.ts` already says the final set belongs to the Redesign.
- **A metric with a colour of its own** shows it in the same place, its icon.
- **Colour is never the only sign:** the name is always beside it.

![The eight category colours in light and dark, and how they look inside the ring in each of the four palettes](design/category-colours.jpg)

The eight category colours, and the icon inside the ring in each palette, light and dark. A proposal of 24 December.

### Type

Inter is the only family, for text and numbers. Its file and its licence (SIL Open Font License) are already in `web/public/fonts/`. `tabular-nums` is on everywhere, so figures line up.

| Use | Size / line, weight |
| --- | --- |
| Big number on the main chart | 32 / 37 px, 600 |
| Page title | 28 / 34 px, 600 |
| Number on a card | 23 / 31 px, 600 |
| Section title | 17 / 22 px, 600 |
| Row title, button | 15 / 20 px and 14 px, 500 |
| Text | 15 / 20 px, 400 |
| Hint, legend, date | 13 / 18 px, 400 |
| Smallest, only for the bottom bar and axes | 12 px |

Every size keeps `calc(Npx * var(--text-scale))`, so the text size setting still works.

*(Not copied here: The neutral colours in light and dark, and the type scale in Inter.)*

Sketch: the neutral colours and the type sizes.

### Shape and spacing

- **Corners:** card 24 px, bottom sheet 28 px, field 16 px, button and chip fully round.
- **Spacing:** 4, 8, 12, 16, 24 and 32 px. Cards sit 16 px apart on a phone and 20 px on a laptop.
- **Touch:** every target is at least 44 px high. Chips are drawn 38 px high and need a 44 px touch area.
- **Edges:** each card has a 1 px edge. Light mode adds `0 1px 2px rgba(23,23,26,.05), 0 6px 18px rgba(23,23,26,.05)`. Since 24 December the shadows are deeper: two layers in light, tinted with the main colour; in dark, a soft shadow below and a thin light line on the top edge. The main button and the chosen option go from the main colour to a slightly lighter or darker one.
- **Charts stay inside the padding.** A fill that touches a rounded corner looked like a stray shadow in the first sketches.

### Navigation and layout

The order is fixed on every screen: **Log, Stats, Timeline, Profile, Settings**. The app opens on the Log.

- **Phone:** a bar fixed at the bottom, with an icon and a word for each section. It starts with four, and Profile joins with the game and the account. Five is the final number: a new feature joins one of them instead of adding a button.
- **Laptop:** the same sections at the top, in the same order, with Settings as a small gear apart. The bar stays in view while the page scrolls.
- **The top of each screen** holds its title and at most two actions, such as the day or the year.
- **Later:** level, experience, badges and challenges fill Profile (plan, step 8.8), and the account joins them (Phase 9).
- **Timeline has two sides,** events and year goals, with a switch at the top. They belong together in the plan already: they share their tags, and a reached goal writes its event on the Timeline. Until the Year goals phase builds them, there is no switch.

| Width | Log | Stats cards | Goals |
| --- | --- | --- | --- |
| Phone, 390 px | 1 column | 2 | 1 |
| Laptop, 1280 px | 2 columns | 3 | 3 |

The content is at most 1160 px wide. Nothing may scroll sideways at 360 px.

## The ring: how a goal is going

Every metric with a goal has a ring. It fills as you get closer to the goal, and its colour compares you with an even pace: the goal divided over the days of its week. An ideal is optional and only adds a second ring.

### What it says

Green, amber and grey never change with the palette, so they always mean the same thing. Only Ideal, and the red of one palette, adapt to it. Each state always comes with its sign and its word.

| State | Sign | Light | Dark | When |
| --- | --- | --- | --- | --- |
| Going well | ↑ | `#36895A` | `#7FD6A0` | At the even pace or ahead of it |
| Behind | ↓ | `#A86400` | `#FFB547` | Below the pace, but above half of it |
| Far behind | ⇊ | `#C9372C` | `#FF6B6B` | Half of the pace or less, with time left. Goals that count days, and limits, have their own rule below |
| Goal met | ✓ | `#1A7A45` | `#2FBF71` | The ring closes |
| Ideal | ★ | By palette | By palette | A second ring closes round the first |
| Not reached | −, or `circle-exclamation-point` for a limit that was passed | `#6E6E78` | `#A3A3AB` | The goal can no longer be met, a limit was passed, or the period ended without it |

The goal colours that depend on the palette:

| Palette | Ideal, light | Ideal, dark | Far behind, light | Far behind, dark |
| --- | --- | --- | --- | --- |
| Blue & violet | `#7A3FE0` | `#A88BFF` | `#C9372C` | `#FF6B6B` |
| Coral & indigo | `#4A4FD0` | `#969BFF` | `#9B1040` | `#FF5C93` |
| Green & amber | `#17171A` | `#F4F4F6` | `#C9372C` | `#FF6B6B` |
| Ink & mint | `#007F86` | `#2FD6D6` | `#C9372C` | `#FF6B6B` |

In Ink & mint, the ideal is a slightly bluer mint than the palette’s own. The original was too close to the green of “Goal met”.

![The six goal states in each of the four palettes, in light and dark, next to each palette's main button](design/goal-states.png)

The six states in every palette, as decided on 24 December.

“Far behind” is new: the sketch had five states and no difference between a little late and very late. The limit of half the pace is a first value, kept in one place in the code, to adjust after real use.

### How it is worked out

- **Fill** = what you have ÷ the goal.
- **Even pace** = the goal × finished days ÷ days in the period. Today isn’t finished, so it never makes you late.
- **A number of days is rounded down.** With “3 days a week”, one day is enough until Friday, and two from Saturday.
- **Paused and skipped days** ask for nothing, so they lower the pace.
- **A goal over a month or a year** works the same way, with the days of that month or year.
- **It never changes a result.** Streaks, records, the daily score and badges use only the final judgement the code already makes.

Example: 5 h of study a week, with an ideal of 8 h.

| Day | Logged so far | Even pace | Ring | State |
| --- | --- | --- | --- | --- |
| Monday | 1 h | 0 h | 20% | ↑ Going well |
| Wednesday | 1 h | 1.4 h | 20% | ↓ Behind |
| Thursday | 1 h | 2.1 h | 20% | ⇊ Far behind |
| Friday | 3 h | 2.9 h | 60% | ↑ Going well |
| Saturday | 5.5 h | 3.6 h | full | ✓ Goal met |
| Sunday | 8 h | 4.3 h | full, and the second ring | ★ Ideal |

*(Not copied here: Seven rings from Monday to Sunday for 5 hours of study a week: going well, behind, far behind, going well, goal met and ideal, in light and dark.)*

The same week in Blue & violet. In the app, the metric’s icon goes inside the ring and the sign goes in the row’s text.

### One rule for each kind of goal

| Goal | What the ring shows | When it is behind |
| --- | --- | --- |
| Total: 20 km a week | The total ÷ the goal | Below the even pace |
| Number of days: gym 3 days a week | Days done ÷ days asked | See “The state of a goal that counts days” |
| Average: 2.5 L a day, each week | It grows with each day logged, and closes when the week ends with the goal met | The average of the finished days is below the goal. Today counts only when it helps |
| Reach, every day: 1 h outdoors | A ring in parts, one for each day asked this week | Never: each part shows how its own day went |
| Stay under: at most 14 coffees a week | It empties and shows what is left | More used than the even pace allows, today included. See “The state of a limit” |
| Stay between: 70 to 75 kg | A needle over a green zone | The last value is outside the zone. Behind at most, never far behind |
| None at all | Days since the last time, towards 1, 7, 30, 90 and 365 days | Never. After a slip it starts again, with no red |
| Every N days | It fills towards the next time | The day has passed. Far behind once it is late by more than half of N |

A ring that empties avoids a trap: a full ring on “at most 3 h” would look like a success. Over the limit, an average is Behind while it can still come back, Far behind when it is over by half or more, and Not reached, in grey, once it can’t come back. A total that passes its limit is Not reached at once.

**How an average fills.** One to reach: the days counted ÷ the days of the period, times how close the average is to the goal. One with a limit empties like a budget: (the limit − the metric’s lowest value) for each day of the period, and each day uses its own value less that lowest one, so a rating from −5 to 5 is never read by its raw number. A finished day with nothing logged takes its share of the budget away. A budget of 0 is a full ring until something above the lowest value is logged.

**When an average can no longer be met:** when the best allowed value on every day left wouldn’t be enough. That is the highest value for a goal to reach (with none, it always can), and the lowest for a limit. An amount with no lowest value has 0, because the app refuses anything below it.

**An average is never “met” in the middle of a week,** because the next days can still change it. Until the week ends, it says “going well”, or “at the ideal so far”. The sketch closes the ring for Water on a Wednesday, so that drawing has to change.

**What exists in the code:** the final judgement of every kind of goal (`metrics/goals.ts`) and the “none at all” slips (`metrics/slips.ts`). **What is missing:** the pace, the two “behind” states, and a fill for each kind. Today the Log draws a bar only for totals and numbers of days.

### Every number belongs to the user

The app never brings a target of its own. Whoever makes the metric chooses the answer, the unit, the step, the goal, the ideal, the period and the days, and can change them on any day. **Every amount, name and number of days in this document is an example**, and so is every one in its pictures.

- The ring reads only what the goal says: its target, its ideal, its period, and the days it asks for.
- A drawing must work for any goal the creator allows: once a week or every day, 1 or 100,000, with or without an ideal, in any unit, with 2 levels or 10.
- The numbers that do belong to the app are few, the same for everyone, and each kept in one place in the code: half of the pace for “far behind”, half of what was asked for red in Stats, the slips rule, the start of the day, and how many values a bar holds.

### The ring follows the period the user chose

| The user chose | The ring | It is complete |
| --- | --- | --- |
| A goal over a week, a month or a year: a total, an average, or a number of days | One ring for that period, filling towards the goal | At the user’s goal; the second ring closes at the user’s ideal |
| A goal for each day: every day, or set weekdays | A ring in parts, one for each day asked in this week | When every part is met; the second ring closes when every part reached the user’s ideal |
| Every N days, stay between, none at all | As in the table above | As in the table above |

**A ring in parts.** Each part shows its own day: green when that day met the goal, the ideal’s colour when it reached the ideal, grey when it was missed, and empty when it is still to come or has no answer. Today’s part fills as the day is logged. A paused, skipped or not-asked day has no part. The sign and the word are today’s, and the text adds the week: “1.2 of 2 L · 5 of 6 days”. Nothing is assumed about how many days are enough. On a day the goal doesn’t ask for, the text says “Not today” and there is no sign.

**“Some days are enough” is a goal the user can make:** a number of days, with an ideal. For example, at least 2 L on at least 4 days a week, ideal 7: the ring closes on the 4th day, and the second ring, with its star, on the 7th. Another user writes 1 and 3, or 5 and no ideal.

### The state of a goal that counts days

For “at least N of the P days of the period”, checked in this order. “Days left” includes today while it isn’t met.

1. **Goal met:** N days done.
2. **Not reached:** fewer days left than days missing.
3. **At the pace** (N × finished days ÷ P, rounded down): Going well. If every day left is needed, Behind, unless the goal is every day of the period.
4. **Below the pace:** Behind. If every day left is needed, Far behind.

An example, with 3 days a week:

| Day | Done | Days left | State |
| --- | --- | --- | --- |
| Tuesday | 0 | 6 | ↑ Going well |
| Thursday | 0 | 4 | ↓ Behind |
| Friday | 0 | 3 | ⇊ Far behind: it needs all three |
| Saturday | 0 | 2 | − Not reached |
| Sunday | 2 | 1 | ↓ Behind: it needs today |

### The state of a limit

The pace of a limit counts today, and for whole things (cups, days) it is rounded up, so using the only one allowed on Monday isn’t a warning.

- **Going well:** at the pace or below it. With nothing left, the text says “none left this week”.
- **Behind:** faster than the pace.
- **Far behind:** faster than the pace, with nothing left and days to go.
- **Not reached:** past the limit, in grey, with how much over and the sign `circle-exclamation-point`. An average over its limit that can still come back is only behind, and keeps its arrow.
- A limit of 0 has a full ring until something is logged.

### The first period, and any broken one

A week, month or year is broken when the metric began inside it, was paused in it, or changed how it is measured. The code already counts such a period only if the goal is met, and never as missed. The ring follows it: it fills, and closes in green if the goal is met. Until then it has the palette’s main colour and no sign, as a metric without a goal, because it isn’t judged: never amber, red or grey, and never “Going well” either. The text says when the first whole one starts: “Your first full week starts on Monday”.

A goal for each day has no broken period, because a day is always whole: a limit passed on the first day is Not reached, in grey, with how much over. “Every N days” has the main colour and “Not done yet” until the first time it is done.

So a goal of any size made on a Saturday never opens with “Not reached”.

### A period that is over, in Stats

On the Log, a finished week that missed is grey. In Stats there are two views. Close up, each day and each week, from Monday to Sunday, is judged alone, and no other day or week makes up for it. From far away, a calendar month or anything longer is judged by its total, however it was spread. With 3 days a week, 12 days meet the month. Decided 24 Dec.

| How it ended | Sign and colour |
| --- | --- |
| Ideal | ★ the ideal’s colour |
| Goal met: it reached what the goal asked over the whole range | ✓ green |
| Not met, above half of the goal | ↓ amber |
| Not met, half of the goal or less | ⇊ red |

- **What it reached and what was asked:** only the days of the month itself count, from the 1st to the last. Totals and days add up. Averages, ratings, and amounts asked for each day compare their average with the goal. A yes or no, or a level, asked for each day compares the days met with the days asked, so 28 of 31 is amber. The ideal adds up in the same way.
- **A limit:** amber when it was passed, and red when it was passed by half or more. Its sign is `circle-exclamation-point` in both, with the words “past the limit” or “far past the limit”: an arrow down would say that it was too little.
- **“Stay between”, “none at all” and “every N days”** don’t add up, so they keep today’s rule in the code, and are amber at most.
- **The words** say how far it was, never that it was late: “below the goal”, “far below the goal”.
- **What a month asks from a goal by week:** the goal × the whole weeks that fit in its days, which is 4 for every month, from 28 to 31 days. For a limit the weeks are rounded up, 5 from 29 days on. So whoever keeps the same days every week, and meets every week, never misses the month. If every week that touches the month was met, the month is met too, whatever the sum says.
- **The text** gives the total first, then the periods: “12 of 12 days · goal met in 3 of 4 weeks”. A streak, a record and each week’s own result don’t change.
- **A first or broken period** asks for less: days before the metric began, paused or skipped don’t count. With less than one whole period left, the range isn’t judged. For a goal by month or year, only the days inside the whole months or years count.
- **While no finished period of the goal was missed, the range is never amber or red.** It is met when its total reaches the goal, or when every period was met. Otherwise it is “not judged yet”, or “not judged” once every period that touches it is over. Someone who meets every week, but on different days, would otherwise see a running month in amber.
- **That rule is only for a range that holds more than one period of the goal.** Inside one period still running, such as a goal by month in this month or a goal by year in this month, Stats shows the progress, as today, and says that it was missed as soon as that is certain. At most 10 a month with 15 on day 12 is over its limit now.
- **The month still running** is judged on its days so far, with the words “so far”. For a goal to reach, today counts only when it helps.
- **An amount asked for on set weekdays** is averaged only over the days asked for. A goal that changed kind or direction inside the range is judged from that change.
- **Required days never answered** aren’t asked for, and the text says how many there are. An average says how many days it comes from.
- **It is the same rule everywhere:** the cards, Months at a glance and the month’s numbers in the Timeline. A range of 8 to 27 days is judged close up, by its periods, unless it is two picked dates.

### Two picked dates

Decided 26 Dec, in [ADR 0024](../adr/0024-two-picked-dates.md). Before, only the whole weeks inside counted, so 18 days with 23.5 h read “23.5 of 10 h”.

- **They add up every day in them,** and say the total and its average a day. Of the goal they say what was asked and the ideal for that many days, “18.5 of 12.9 h · ideal 20.6 h”, and not how many weeks were met: the dates cut them.
- **The goal is worked out for that many days.** n is the days that count: not those before the metric began, paused, skipped, or required and never answered. Today counts for a limit; for a goal to reach, what was done today adds and today asks for nothing.

| Goal | What it asks for in n days |
| --- | --- |
| A total or a limit, a week | goal × n ÷ 7 |
| The same, a month or a year | For each month or year touched, its share: goal × its days inside ÷ all its days, added up |
| A number of days a week, month or year | The same, rounded to the nearest whole day: 7.7 asks for 8, 7.4 for 7. A half goes up |
| Every day, or set weekdays | The real days in the calendar |
| An average | Unchanged |
| “Stay between”, every N days, “none at all” | As in any other range |

- The ideal is worked out the same way. A goal that changed inside is counted by parts, added up first and rounded once.
- **It is judged against the number shown.** What the page says is asked and what decides are the same number: with the metric’s own decimals and at least one, to the minute for a time, and whole from 1,000 on.
- **The two fair rules stay and win over the sum** ([ADR 0022](../adr/0022-a-month-judged-by-its-total.md)): whoever met every period of the goal that the dates touch is never told they missed, and while no finished period was missed it is never amber or red. When a rule decides, the words say it: “every week was met”.
- **A goal of few days can round to 0.** Then no number is asked and its own periods decide. A period that the dates only touch in part is never “missed”: it is not judged, unless it was met.
- **The same days never have two answers.** Up to 7 days stay as they were. Two dates that are exactly a calendar month or year, or the days that 3 months, 6 months or All show, are read as that range.
- **“So far” has its line** there too, for the goals of the first two rows, only where it agrees with the verdict.

![Two picked dates, and what each kind of goal asks for in 18 days](design/session-3/two-dates.jpg)

### From the ring to Stats

Pressing a metric’s ring on the Log opens that metric in the main chart of Stats. The small drawing of a metric without a goal does the same. The metric’s name still opens its menu.

- **The range is around the day open on the Log:** its week for a goal by day or by week; its month for a goal by month, every N days, “none at all” or no goal; its year for a goal by year.
- **Back,** also the phone’s, returns to the same day and the same place on the page.
- **It never logs a value.** What is being typed in an open row isn’t stored: a message says it, and “Recover” brings it back.
- It is a real button, 44 px or more, with a name for screen readers.

### The first days of a new user

The design is for someone who opens the app with nothing in it, before it is for someone with a year of data. Today, one metric made and nothing logged gives a Stats page with “0 of 0 days” and five empty sections. Each screen has a first state:

| Moment | What it shows |
| --- | --- |
| Nothing yet | The welcome screen, without the bar: the templates, your own metric, the demo, a copy, and at the end the language, the palette, and light or dark. Settings has the same choices, always |
| The first metric is saved | The Log, on its row. The streak card says “Log one thing to start”. No days to fill in, no lists, no count of goals |
| One or two metrics | One centred column on a laptop, not two half-empty ones |
| A metric without a goal | Its small drawing with only the days since it began. Never an empty ring |
| The first period of a goal | The rule above: never amber, red or grey |
| Stats, nothing logged | One message with a button to the Log. No empty chart, card or table |
| Stats, the first days | The days there are, with no average line until there are 4 of them. A card shows its figure, and no comparison until there is a period before |
| A part that needs more days | One line in its place, with what is missing: “By weekday needs 3 more weeks”. Records say how many days are missing for the first one |
| Everything archived or deleted | The Log says so, with “New metric” and the way to restore |
| The Timeline, empty | One line, and the button to add the first event |

The other end counts too: 200 metrics, a name of 60 characters, a unit of 12, 10 levels, a rating from −5 to 5, three decimals, and five years of days.

## Charts and small drawings

The shape of each line says what it is, so the main chart can be read without a legend.

### The main chart

| Part | How it is drawn | Why |
| --- | --- | --- |
| Days that connect (sleep, mood, weight) | A soft shape, even from top to bottom | It rises and falls |
| Amounts that add up (km, cups, hours of study) | Capsules from zero, one per day, week or month. A month and a year also have “So far” | How much, and how much is left |
| Yes or no, levels, “none at all” | By day, a calendar with a circle per day. By week or month, capsules for a yes or no and columns for levels | The circles show which days, and the capsules how many |
| Average | A 3 px curve in the main colour: 7 days, 4 weeks or 3 months | It moves |
| Goal | A straight line of dots in the text colour | It stays still |
| Ideal | A straight line of long dashes in the ideal’s colour, with “ideal” and its value at the right end. The shape differs from the goal’s dots, because in Green & amber both lines are black or white | An extra, not a duty |
| Timeline event | A small diamond on the base line | It explains a dip |

- The shape is 46% of the main colour, even, in light and dark (26 Dec, it was a gradient). The line has a thin edge in the card’s colour all along, so it reads over it. The band from the lowest to the highest day, by week or month, is quieter.
- **The legend names the average, first and larger:** “7-day average”, then “Each day”; by week or month, “Average of each week”, then “From the lowest to the highest day”.
- A goal that changed makes its line step, as today.
- A yes or no is never drawn day by day as a line. That is today’s rule. Its days are a calendar, and its line counts the days done in each week.
- One button picks the metric from a list with icons. Another choice picks Week, Month, Year or All.
- Arrows move by one week or month, and tapping the date picks one directly. Tapping the chart reads a day.
- On a phone, a year is shown by weeks. Day by day over a year is for the laptop, except a yes or no and levels, whose twelve small calendars fit three a row.
- **Line, capsules or dots:** the code already decides it (`summary`, in `stats.ts`). A metric summed up as an average gets a line; one summed up as a total gets capsules; a yes or no gets dots by day. Keep that rule, so Water, an average, stays a line.

### Two kinds of number, two kinds of drawing

- **An average** (sleep, mood, weight, and any amount whose maker chose the average): the line with its soft shape. See `averages.jpg`.
- **A total** (study, coffee): capsules that start at zero. A 0 is a small dot on the floor, and a day with no value has nothing at all. An amount that can go below zero, such as a balance, hangs from the zero line.
- **Yes or no:** dots. A count of days done, by week or month, is a total too: capsules.
- **Levels** and “none at all” are circles that fill, and columns. See “Levels”.
- **“Stay between”** and a metric measured another way before keep their own drawing.

![Sleep, mood and weight as lines with their soft shape](design/session-2/averages.jpg)

### Amounts that add up

The same on the cards and, larger and with axes, in the main chart.

| Range | What it shows |
| --- | --- |
| A week | One capsule per day, Monday to Sunday, each with its value |
| A month | Two charts, clearly apart: “So far”, the total growing day by day, above; “Each day”, one capsule a day, below |
| 3 and 6 months | One capsule per week |
| A year | “So far” above; “Each month”, one capsule a month, below |
| All | One capsule per month. With every day in one calendar year, it is drawn like a year |

- **The two charts are never mistaken for one:** each has its own box, background and title, and there is a space between them.
- **A calendar year always goes by month,** however few of its days have passed. Two picked dates follow the row nearest to their length.
- **The main chart keeps its own choice** of day, week or month, which rules the capsules. This table is only where an amount starts. A yes or no starts as before: by day up to three months, then by week or month.
- **By day in the main chart,** each week’s total is under its days, with its sign.
- **When the goal was met or the limit passed,** “met on 18 Dec”, “limit passed in August”, is about the total of the whole range, so it is said only beside “So far”, on a card and in the main chart (27 Dec).
- **A number never reads as the goal while the result is the other one.** For a limit of 2 passed with 2.03 it says 2.03: it shows the decimals needed to tell them apart, on cards, in totals, in the months and in the label under the mouse (27 Dec).
- **A capsule is exactly as high as its value,** with its corners at most half its height, and never under 2 px, so a small one isn’t taken for a 0 (26 Dec, it was never lower than it is wide).
- **A capsule is never narrower than 3 px.** Where it would be, the next grouping takes its place, and that one isn’t offered.
- **On a phone** a card keeps the capsules, and “So far” only if both read well at 360 px. The main chart always has it.
- **Comparing two metrics** stays two lines.

![A week, a month and a year of study and of coffee, in capsules](design/session-2/amounts-week-month-year.jpg)

![Study by week from August to December, in four looks, with the label under the mouse](design/session-2/amounts-3-and-6-months.jpg)

### The goal or limit on the chart

- **A line of dots at what is asked,** with its words (“goal 20 h”, “limit 2 a day”), wherever the drawing has the goal’s own scale: a goal for each day on the daily capsules, one by week on the weekly ones, “So far” at what the whole month or year asks, and “Each month” at what each month asks.
- **Where the scale isn’t the goal’s, there is no line,** only words: “6 of 5 h”. A single day of a weekly goal is never good or bad. (“Met on Friday” stood there too: a week has no “So far”, so it isn’t said, 27 Dec.)
- **Weekly capsules with a goal or limit for each day** show the average per day, with the user’s own number as the line. A daily limit is never added up over a week.
- **What is asked** comes only from `metrics/total.ts` (ADR 0022).
- **It always agrees.** In a finished range, “So far” ends at or past the line exactly when the app says that the goal is met, or that the limit was passed. Where it can’t, there is no line and the words say it. The list is in `docs/plans/redesign.md`.
- **A range still running** keeps the app’s judgement for its words and colours. The line is what the whole range asks, and the text says what is left: “3 left for 7 days”.
- **A goal that counts days,** on an amount, has its line only on daily capsules, at the amount that makes a day count. On a yes or no, the capsules count days themselves, so the line is there by week or month. “Stay between” is a soft band. “None at all” and “every N days” have no line. The ideal keeps its line in the main chart only.

### One colour, stronger with more

- **One hue of the palette** in a capsule, with no amber and no violet. More intense means more: brighter in dark, darker in light.
- **There is a clear step at the goal or limit.** Below it, the pale part of the scale; at the goal or above, or over the limit, the strong part. “So far” does the same past the line.
- **With no goal,** the whole scale, by the largest one shown.
- **Three tokens per look,** low, middle and high, at 0, 0.55 and 1 of the scale. Below the goal goes from 0 to 0.20; at the goal or above, from 0.62 to 1. Every tone has 3:1 against the page, the card and the inner box.
- **Colour is never the only sign:** the height against the line and the words say the same.

| Look | Low | Middle | High |
| --- | --- | --- | --- |
| Blue & violet, light | `#4f8ed6` | `#0b63c4` | `#042f5e` |
| Blue & violet, dark | `#3f7ba6` | `#4db2ff` | `#c9e9ff` |
| Coral & indigo, light | `#d56f55` | `#c23f22` | `#6a1d0c` |
| Coral & indigo, dark | `#a8614c` | `#ff8a66` | `#ffd9cc` |
| Green & amber, light | `#5f9a76` | `#1f6b3c` | `#0a331b` |
| Green & amber, dark | `#5b8a70` | `#a4e0bd` | `#e6fff1` |
| Ink & mint, light | `#8c8c92` | `#4a4a50` | `#17171a` |
| Ink & mint, dark | `#77777f` | `#c4c4cc` | `#ffffff` |

These are where the tokens start; `style.css` has the ones that pass the contrast test.

### Yes or no in each range

The same dots in every range: 7 large ones for a week; the calendar for a month; weeks across and days down for 3 and 6 months; twelve circles, one a month, for a year; a dot per month, in rows by year, for All with several years. A “no” is a small dot, whatever a blank day counts as, and a blank day has none. A “no” on a day the goal doesn’t ask for keeps its own mark. The dots grow to fill a card that stands beside a taller one, as far as its width allows.

![A yes or no over a week, a month, 3 and 6 months, a year and all time](design/session-2/yes-no.jpg)

### Levels

Decided 26 December. The Log and Stats speak the same language: a full circle is a lot, on both.

- **A day is a circle that fills like a glass:** empty is the first level and full is the last, in between by its place among the levels in use that day, to the power of 1.3. The first level is the one with the lowest score, wherever it stands on screen. It is one calculation for the tiles of the Log, its small drawings, the cards and the main chart.
- **“None at all”,** for a yes or no and for levels: a clean day is an empty ring in the main colour, and a slip fills in amber, whole for a yes. A soft band joins the clean days in a row.
- A day with nothing logged has no circle. Paused, skipped and not asked for keep their marks.
- **Up to 3 months, a circle a day. From 6 months on, columns:** one a week for 6 months, one a month for a year and for All, and one a year when the months don’t fit.
- **A column is as high as its number of days,** in one part for each level, the strongest on top. In 6 months a whole column is the 7 days of a week, the same for every metric; by month, the tallest one fills the card, and the number of days is above each.
- **Is the first level “nothing”?** It is with a “none at all” goal, or where less is better, or, where neither is better, when a blank day counts as it. Then its days are left out of the column and of its number. Elsewhere it is something that happened (“Bad” sleep): it is an outlined, empty part at the bottom, and the columns have no number above. The rule is read at the range’s end, for the whole drawing.
- **The tones:** the first is 42% of the colour over the card, the last is the whole colour, the rest in equal steps. Every part has a thin outline in the whole colour, so the pale ones have 3:1 too. The label under the mouse always says the level and its days. The colour is amber for “none at all” and the main colour for the rest.

![Levels in every range of a card, where the first level is nothing and where it isn’t](design/session-3/levels.jpg)

### A year

January to December of one year, with its arrows. “12 months” goes; an old address with it opens Year. All, when every day is in one calendar year, is drawn like Year; in a log’s first 45 days it goes by day. With several years it stays as it is until Phase 7, except levels, which have their columns.

| Kind | On a card | In the main chart, as it starts |
| --- | --- | --- |
| Amount that adds up | “So far” above and “Each month” below. On a phone only “Each month” | The same two charts |
| Average | A line a week with a soft band from its lowest to its highest day, the letter of each month, and under it that month’s average. On a phone, no averages | The same line and band, with the axis |
| Yes or no | Twelve circles, one a month, with the number of days inside, filled by its share of the days that count. “None at all”: its slips inside, filled in amber, and empty in the main colour with none | Twelve small calendars, a dot a day, each month with its name and its number |
| Levels | Columns by month | Twelve small calendars, a glass a day; the month’s number only where the first level is “nothing” |

- **The twelve circles use the height they have:** two rows of six, or three rows of four where that makes them larger, as beside a taller card (27 Dec).
- A month to come is a faint empty circle, never a zero. A month with nothing logged is not a zero either.
- The main chart keeps its choice of day, week or month. Twelve calendars are “Day” for a year.
- **Each month’s name in the twelve calendars opens that month.** On a phone, a tap on a month opens it.

![A card of Stats over a year: two amounts, an average and a yes or no](design/session-3/year-cards.jpg)

![The main chart over a year, for four kinds of metric](design/session-3/year-main-chart.jpg)

### The “i”: how to read a chart

- **A round button with an “i”** at the top right of the main chart, Months at a glance, By weekday and How your metrics move together. Never on a card. It is 44 px, with a shadow under the mouse and the palette’s colour while open.
- **It explains the kind of drawing on screen,** with a small made-up example and three short sentences, their first words in bold. It changes with the range, the grouping and the metric. With two drawings, “So far” and its capsules, it explains both. It never reads the user’s data and never talks about their metric.
- **For two metrics it is longer,** and a button inside opens “How are they compared if they are measured differently?” in the same panel, with a way back.
- **To close it:** an X at the top right, Esc, a press outside, or the button itself. The focus goes in and comes back. On a laptop it is a panel over the chart, inside the window; on a phone it comes up from the bottom.
- **The panel opens under its button** while all of it fits there. If not, it opens beside the button, as high up as it needs, so the button stays in reach; in a window too low for it, it scrolls inside.
- **It says only what is in the drawing:** a line without gaps in it by rule doesn’t speak of gaps, and the part of a goal that isn’t drawn isn’t named. With nothing drawn there is no button.
- **With two drawings** the title is “How to read this chart”, and each has its own name over its example.
- The examples use the same tokens in the 8 looks, and are hidden from a screen reader, which reads the sentences. The words are in [`explanations.md`](design/session-3/explanations.md).

![The “i”: where it is, its three states and its panel](design/session-3/info-button.jpg)

### Reading a chart with the mouse

- **Pointing at a capsule, a dot or the line shows its label,** on the cards and in the main chart: which day, week or month, the value, the dates, and how the goal went. “1st week of August · 10.5 h · 3–9 Aug · ideal”.
- **A week belongs to the month of its Thursday.** Its dates go with it, so nobody has to count.
- **The pointed one gets an outline.** The label never covers it and never leaves the card.
- **On touch, only the main chart has it:** a tap on a card turns it. The keyboard and screen readers read the days in the main chart.

### The cards follow the range

The range picked for the main chart also rules the cards, the change against the period before, and By weekday. This is how Stats works today. The first sketch mixed December in the chart with “this week” on the cards. The working sketch uses the range’s own words.

On a card, a week or month still running shows the ring. A longer range shows a ring of what was reached against what was asked, by the rule of “A period that is over, in Stats”, and how many periods met the goal.

### Metrics without a goal

Each has a small drawing in the same 44 px place where others have a ring. They use the main colour only: without a goal there is no good or bad, so there is no green or red.

| How it is measured | Drawing | Second line of the row |
| --- | --- | --- |
| Rating, hours, weight | Curve | Average, and the change from the 7 days before |
| Kilometres, cups, +1 | Seven dots, bigger with the amount (it was: bars) | Total or average of 7 days |
| Yes or no | Seven dots: a big one is yes, a tiny one is no | Days out of 7 |
| Levels | Seven circles, filled as under “Levels” (it was: stairs) | Days at the best level |

![The small drawing for each way of measuring a metric](design/small-drawings.jpg)

Sketch: the drawing for each kind of metric.

**Their scale is the lowest and the highest value of the last 90 days,** not those of the week, so a calm week looks calm. A day with no value is joined with dots.

![The same seven days with the scale of the week and with the one of 90 days](design/session-2/log-small-drawings.jpg)

## Every screen in the new look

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

![The five sections on a phone in dark: Log, Stats, Timeline, Goals and Settings](design/phone-dark.jpg)

Sketch: the sections on a phone, dark. The bar will have five buttons, Log, Stats, Timeline, Profile and Settings, and the streak will say “Days you logged something”.

![The same five sections on a phone in light](design/phone-light.jpg)

Sketch: the same sections in light.

![The Log on a laptop in dark and light, in two columns](design/log-laptop.jpg)

Sketch: the Log on a laptop.

*(Not copied here: Stats on a laptop in dark and light, with cards in three columns.)*

Sketch: Stats on a laptop.

*(Not copied here: Timeline, Goals and Settings on a laptop in dark.)*

Sketch: Timeline, Goals and Settings on a laptop.

![Adding hours in a row, the records of a metric opened, the missing days, and the streak](design/log-answering-records-missing-streak.jpg)

Sketch: adding hours, records opened, days to fill in, and the streak.

![History, deleting, archived and the first time screens](design/history-delete-archived-welcome.jpg)

Sketch: History, deleting, archived, and the first time.

### Stats, part by part

Stats keeps today’s way of working and gets a new drawing. It is the most important section, so it has a working sketch with 299 made-up days: every button in it works, on a laptop and on a phone. The order from top to bottom is fixed.

![The whole Stats section on a laptop in dark, with two cards turned to their records](design/stats-laptop-dark.jpg)

Working sketch: Stats on a laptop, dark, top half and bottom half. Sleep and Water are turned to their records.

![The whole Stats section on a laptop in light](design/stats-laptop-light.jpg)

Working sketch: the same in light.

![The whole Stats section at phone width, in five strips](design/stats-phone.jpg)

Working sketch: Stats on a phone, from top to bottom in five strips, with the bar at the bottom of the screen.

| Part | What stays | What is new |
| --- | --- | --- |
| 1. Range | This week, last week, a month, 3 and 6 months, all time, any two dates | Arrows step to the whole week, month or year before, or by the picked days. From “This month”, with its days so far, to the whole month before. The date opens From and To |
| 2. Main chart | One metric or two, by day, week or month | The new drawing, and what fell short of the goal seen at a glance |
| 3. Every metric in this range | One card per metric, for the range picked | A tap turns the card to its records, and it stays turned |
| 4. Months at a glance | Each metric, month by month | One calendar year. A sign and a colour with a goal, water without one. It no longer depends on the range |
| 5. By weekday | The average of each day of the week | The chance of each day, in percent, in one sentence and seven bars |
| 6. How your metrics move together | Pairs, same day or next day, with the honest warnings | The strongest links on one side; on the other, any two metrics you choose, in plain words |

#### Main chart

- **Below the goal is visible without reading.** The line itself says it: pale below the goal, full once it is met, and in the ideal’s colour above the ideal. Behind it, a soft shape shows each day. There are no dots. A week that isn’t complete is left out of the line, because it can’t be judged yet.
- **Yes or no, and levels, by day:** a calendar with a dot per day, or a circle that fills for levels. A big dot is yes, a tiny one is no, also when it is the default. A day with no value at all has no dot, and needs no mark or legend. Yes days in a row are joined by a soft band, and with “none at all” the clean ones. A month shows the week’s total and its sign at the end of each row; a longer range shows one small month beside another, each with its total and its sign. This is the monthly calendar per metric of step 7.2 of the plan, agreed on 24 December.
- **The same metrics by week or month:** a capsule of the days done, against the goal and the ideal, or a column of levels. This is where you see it change over time.
- **Cups, hours and other totals:** capsules by day, week or month. See “Amounts that add up”.
- **Timeline events** are a diamond on the base line with a thin line up. Pointing at that day, or tapping it, shows what you wrote.
- **Reading a day:** a line follows the finger or the mouse, with the date, the value, how the goal went, the second metric and the event. A button there opens that day in the Log.
- **The pointer never jumps:** its circle sits on the line, a smaller dot marks that day’s own value, and the label keeps to one side of the line. It stays on the nearest day, also between two days and past today.
- **Each axis says what it measures** in two or three words at its end, such as “hours a day”. With two metrics, each axis has the name and the colour of its line.
- **Comparing two metrics** draws two solid lines, each with its own scale: one in the main colour, the other in the palette’s colour for a second line. Goal lines hide meanwhile, so the picture stays clear. The axis, the name and the label have the colour of their line, in a shade that reads as text (4.5:1).

  | Palette | Second line, light | Second line, dark |
  | --- | --- | --- |
  | Blue & violet, Coral & indigo | The text colour | The text colour |
  | Ink & mint | `#00806a` | `#1fc7a2` |
  | Green & amber, copper | `#d4602a` | `#ff8a5c` |
- **From one time of your life to another:** besides two dates, the range can go from one Timeline event to another, such as “since the move”. New, a proposal.
- **A change of metric or range** draws the chart again from left to right in 650 ms.

![Two metrics compared, in the 8 looks](design/session-2/two-metrics.jpg)

![Six states of the main chart: calendars of dots for reading and coffee, weekly line for exercise, sleep against stress](design/main-chart.jpg)

Working sketch, the main chart: a month of yes or no; a month of cups; three months side by side; days per week as a line; every month since March; and two metrics together.

#### Months at a glance

- Months are calendar months, from the 1st to the last day. That is how the app already counts them.
- **Why it seems to say 26:** today’s headings read “Dec ’26”, and 26 is the year. The new headings show only the month, and the year is written once above the table.
- **It shows one calendar year,** January to December, whatever range is picked above. Arrows go to other years with data. Months to come are empty and quiet, and the one still running says “so far”.
- **Each cell is that month’s average,** so months of different lengths compare: per day, or per week for a goal by week. A yes or no is its share of days, or its days a week for a goal by week; levels, the share of days above the first level. A goal by month shows the month’s total, which is what it asks. A goal by year shows its number with no colour, because a month isn’t judged by it. The card and the main chart give the same number for the same month.
- **It counts what was asked** (26 Dec). A yes or no, or levels, asked for on set weekdays says “6 of 13”, done out of asked, and “6/13” on a phone. Every N days says how many times: “2 times”. The rest keep their average.
- **With a goal:** the state’s own colour, strong and solid in light and in dark, with its sign and number, at 4.5:1. A star is the ideal, ✓ the goal, ↓ below it, ⇊ half of the goal or less, and `circle-exclamation-point` a limit that was passed. The rule is under “A period that is over, in Stats”. The label says what was reached and asked: “20.5 of 20 h in 4 whole weeks”.
- **Without a goal, the cell fills like water,** in the category’s colour. The height is the value in the metric’s own range: full at its highest, half in the middle, almost empty at its lowest. The surface is the shape of that month’s real days, smoothed three by three; with fewer than 3 days logged it is flat. The number is in its own strip below, never on the water. It never says better or worse.
  - A rating goes from its lowest to its highest value. A yes or no and levels: every day is full, and the surface is the share of the last 7 days.
  - An amount goes from 0 to its upper limit or, with none, to the highest point of the year. A metric that keeps its last value, such as weight, goes from its lowest to its highest of the year, starting at a quarter.
- **An incomplete month** has 5 days or more with nothing logged at all. Paused and skipped days, days before the first one and days to come don’t count. It keeps its colour and number, gets diagonal lines and a dashed edge, and its heading says how many: “9 empty days”.
- **Two groups,** with a goal and without, each in the user’s order, and a legend with the states and “incomplete”.
- **Every cell opens that month in the main chart,** and looks like it can be pressed.
- **On a phone** it scrolls inside its own box, the names stay in place, and it opens on the current month.

![A year of months: signs and colours with a goal, water without one, and an incomplete March](design/session-2/months-at-a-glance.jpg)

*(Not copied here: The label shown when pointing at a month with a goal, a month without one, a weekday bar and a card.)*

Working sketch, under the mouse: a month with a goal, a month without one, a weekday and a card.

#### By weekday

- **One sentence first:** “You study German on 83% of Tuesdays, and on 13% of Fridays.”
- **Chance or average.** Chance is the share of Mondays, Tuesdays and so on when it happened. What “it” is depends on the metric, one rule for its seven days, worked out over the whole range, and the sentence says it: a goal for each day, reached; a yes or no, done; “none at all”, a day without; levels, above the first one; an average, above your own average; any other total, done or above your average, whichever splits your days closer to half. Average is the usual amount on that day.
- **Seven bars and a dotted line** for your average on any day.
- The bar stands in a pale column that is 100%, so 83% looks like 83%.
- **Pressing a bar opens that day:** the list beside it becomes “Your Tuesdays”, with the chance of each metric and how it differs from any other day. The numbers are the ones of today’s grid.
- **“Your clearest weekday habits”** lists up to five patterns of all metrics, only the ones that are at least “probably a habit”, and says so plainly when there is none. A tap shows one in the bars.
- **“Compare every metric”** opens the grid of today, with all metrics and all days.
- **It says how sure it is,** by the number of days and by how far that day is from the rest: “a clear habit”, “probably a habit”, “the days are quite alike” or “too few to trust yet”. With many metrics some weekday always looks special by chance, so the two marks are strict: 3.5 and 2.6 standard errors (25 Dec).

*(Not copied here: By weekday with Tuesday pressed and the list called Your Tuesdays.)*

Working sketch: Tuesday pressed, with “Your Tuesdays” beside it.

#### How your metrics move together

- **Two ways in.** On one side, the strongest links the app found, in two groups: “Move together” and “Move opposite”. A menu keeps only the links of one metric, as step 7.5 of the plan asks. On the other side, two menus to choose any two metrics, with a button that swaps them.
- **Each link is a short sentence,** “More sleep, more energy”, with four small marks for its strength: weak, moderate, strong or very strong. A pair with no clear link says so.
- **It shows how it knows:** the app splits your days in two groups, those with more sleep and those with less, and puts the average energy of each side by side, with the difference.
- **Three drawings of the same pair:** “Average”, a line with a soft band for the middle half of the days; “Each day”, a dot for each day; and “Over time”, both metrics as lines, each with its own scale. One sentence says how to read the one you see.
- **The axes explain themselves:** “↑ Energy, out of 10” on top and “Sleep, hours a day →” below. The arrow says which way is more.
- “Next day” looks at whether today’s metric goes with tomorrow’s other one.
- “Open both in the main chart” sends the pair there, with all its ranges.
- The warnings of today stay: how many days, how sure, the checks for weekends and drift, and “never proof of a cause”.

*(Not copied here: Sleep and energy by day and over time, and exercise with water as two kinds of day.)*

Working sketch, a chosen pair: each day, over time, and a yes or no metric as two kinds of day.

**The last two parts keep a range of their own,** 3 months, 6 months or all. With the range of the page they are empty most of the time: a pair needs at least 7 days, and a weekday needs several weeks. New, a proposal.

**“Everything logged in this range” goes.** It is a very wide table that nobody reads. What it was useful for stays elsewhere: “Show as table” under the main chart, opening a day from the chart, and the export with every value.

### The card that turns: records behind each metric

Each metric in Stats has one card with two sides. The front shows how the metric did in the range you picked. A tap turns the card in 3D, like a playing card, and the back shows its records.

| Side | What it shows |
| --- | --- |
| Front | Icon or ring, name, the figure of the range, how its goal went, the change against the period before, and a small chart |
| Back | “Sleep records”, the best and the worst day with their dates, the goal’s streak, and two buttons: “All 9” (as many records as it has) and “Chart it” |

- **To turn it:** tap anywhere on the front. Tap the back, outside its buttons, to return. With the keyboard: Enter or Space, and Esc to return.
- **The movement:** half a turn round the vertical axis in 550 ms. The card keeps its size and place, and its neighbours don’t move.
- **Cards stay turned:** turning one never turns another back, so you can read several records at once. Each one returns when you tap it again.
- **The two sides cover different times.** The front follows the range. The back covers all time, and once opened it can show a single year.
- **“All 9”** widens the card in its place and lists every record the metric has today: best and worst week and month, days in a row, periods at the goal, slips and the rest.
- **“Chart it”** sends the metric to the main chart at the top and scrolls there.
- **A metric without enough days** still turns, and says how many days are missing for its first record.
- **With “reduce motion” on,** the back appears at once, without turning.
- **Screen readers** hear a button, “Sleep, show records”, and never read the hidden side.

### Answering on the Log

Every row ends in a button that says what it does, so nobody has to guess that a number can be pressed.

| How it is measured | Before it is touched | What opens in the row | Answered |
| --- | --- | --- | --- |
| Any typed amount, a time too | + Add | The total in large figures, − and + by the metric’s step, and four quick values. Pressing the figures types it | 7 h 45 and a pencil |
| An amount with two limits, if its maker chose the bar | + Add | The bar, as for a rating | 6.5 km and a pencil |
| Last value kept: weight | 72.8 kg, in quiet text | The same control, on the last value: ✓ keeps it for today, or type a new one | 72.8 kg and a pencil |
| +1: coffee | One pill: the total, and “+1” | “+1” opens nothing: one tap adds one. The total opens the row, to type it or take back | The same pill |
| Yes or no, optional: gym, tidied up | Empty circle | Nothing: one tap is yes, another takes it back | Full circle with ✓ |
| Yes or no, required, “none at all” or that stays blank | Its two words | One button for each word | The word and a pencil |
| Bar: happiness, stress | + Rate | A panel under the row with the number large in the middle, a thick bar, and − and + at its ends. See “An open row” | 7 and a pencil |
| Buttons: ratings of up to 7 values | + Rate | One button per value | 4 and a pencil |
| Levels: sleep quality, alcohol | + Pick | One button per level | OK and a pencil |

- Only one row is open at a time. Opening another closes it. Nothing is stored until “Done”: see “Saving with Done”.
- A bar opens with its handle in the middle and stores nothing until it is touched. “Clear” takes an answer back.
- The question is the metric’s own hint: “How long did you sleep last night?”
- The bar moves with a finger, the mouse or ← and →. The field takes the number keys, and Esc closes the row.
- A row never says that it wasn’t answered: no “not answered yet”, “not rated” or “not logged yet”, no question mark and no dashed edge. A metric with a default simply shows it, in quiet text: No is an empty circle, a +1 shows 0, levels show their first one, a kept value shows itself. A metric with no default, because it is required or its maker chose blank, shows its button and nothing else. Nothing is stored until it is touched, as today.
- The quick values are the metric’s own: the four logged most often in the last 30 days. A new metric has none. Hours and other amounts share one control, because a user who writes “h” as a unit makes a plain amount.

![Each kind of answer on the Log, before and after answering](design/answers.jpg)

Sketch: how each metric is answered.

### An open row

Decided 25 December. The closed row stays as it is.

- **An open row is a sunken box** under the top of the row, which doesn’t change (26 Dec, it was a soft gradient of the palette). It is clearly another surface, with a deep inner shadow, and its − and + and its tiles stand out of it. Its controls use the whole width and are 44 px or more. The lines between rows are a little stronger.
- **A rating:** the number large and in the middle, always with the decimals of its step, in figures of one width, in a place that never moves. A thick bar, − and + at its ends, its two ends written, and the goal marked under it when the goal is on the rating itself. With up to 7 values, a button for each, all of the same width.
- **An amount or a time:** its value large, in an outlined field that can be typed in, − and +, the metric’s own quick values in equal parts, and how the goal or limit goes. A new metric has no quick values and no empty place for them. The total of a +1 metric opens the same panel.
- **Levels:** equal tiles, each with a circle that fills as under “Levels”, its name and its hint. **Two words:** two large tiles. One press answers and closes.
- **The signs of two words:** ✓ for yes and a dash for no. A check never celebrates a slip: with “none at all” it goes on the answer without it, and the other tile has the metric’s own icon. When the maker wrote two words and there is no goal, a full and an empty circle.
- **“Done” and every main button of a dialog** have no coloured glow. In light they keep the main colour. In dark they have a quieter one, with dark words at 4.5:1: `#2692dd`, `#dc6b47`, `#97cfaf` and `#d0d0d0`, for Blue & violet, Coral & indigo, Green & amber and Ink & mint.
- **Everything else a row does stays:** Clear, typing, the keys, Esc, and one row open at a time.

![An open row: a rating, a time, levels and two words](design/session-2/answering.jpg)

![The same on a phone](design/session-2/answering-phone.jpg)

![An open row since 26 December: a rating, levels, closed without “Done”, and the total of a +1 metric](design/session-3/open-row.jpg)

### Saving with Done

Decided 26 December. Before, every change was saved 600 ms after it was made.

| What the user does | What happens |
| --- | --- |
| Moves the bar, presses − or +, types, picks a quick value | It shows in the row. Nothing is stored |
| “Done”, Enter or Ctrl+S | It is stored and the row closes. A default or a kept last value is kept |
| Presses outside the row, its name, or its own button, now “Close” with an arrow up; or Esc | The row closes and nothing is stored |
| Opens another row, changes day, presses the ring, or goes to another section | The same, and then what they asked for |
| Presses one level, one of two words, one of a few values, a tick or “+1” | Stored at once |
| “Clear”, shown only when something is stored | Taken back at once, the row closes, and the message offers Undo |

- **If what was closed had a change, a message says it and brings it back:** “6.25 wasn’t saved in Diet · Recover”. “Recover” goes to that day if it is another one, opens the row and puts the number back, still not stored. With no change there is no message.
- A drag that starts inside the row and ends outside doesn’t close it. Scrolling doesn’t either, nor moving the focus with Tab. A press on the message isn’t a press outside.
- “Done” on an empty row closes it and stores nothing. With a stored value that was emptied, it is a Clear.
- Closing the window or the tab with a change in an open row asks first.
- A failed save keeps its message, with Retry, and nothing is lost.
- “Next: …” and the folding of a category follow what is stored, never what is only shown.

### “+1” is one pill with two numbers

On the left the day’s total. On the right, a raised piece with what one press adds, in the metric’s own step (“+1”, “+0.25”). Nothing else stands beside them. The unit is in the open row and for a screen reader; a time keeps its form.

- **The total opens the row:** a large number that can be typed, − and + by the metric’s step, “Clear” and “Done”.
- **Taking back a press too many is: the total, −, Done.** When the new total is what is left after taking back the newest taps, those taps are undone, so the others keep their times. Any other total is stored as a correction.
- Twenty quick presses are still twenty, in order. The saving circle shows in the raised piece only after 0.4 s, without changing its width. At the highest value the piece is off and says why.
- Two tokens per look, with text on them at 4.5:1. These are where they start:

| Palette | Light: total | Light: +1 | Dark: total | Dark: +1 |
| --- | --- | --- | --- | --- |
| Blue & violet | `#d2e5fe` | `#8ebdfd` | `#0f304a` | `#08659f` |
| Coral & indigo | `#ffd9d0` | `#fe9d87` | `#472217` | `#984329` |
| Green & amber | `#c6efd0` | `#77d293` | `#0b3723` | `#017349` |
| Ink & mint | `#baf1e1` | `#4ed4b6` | `#02372c` | `#05715c` |

![“+1” in the four palettes, light and dark](design/session-3/plus-one.jpg)

### Yes or no: one tap means yes

“Yes, I went to the gym today.” “Yes, I tidied my room today.” A tap says yes, and a day without a tap counts as no once it is over. The app never stores that no: it works it out, as it does today.

- **It explains itself.** Under the first yes or no a user creates, and in the card of that answer in the creator: “Tap when you did it. A day you don’t tap counts as no.”
- **Required keeps two answers.** It has no default, so the app has to know a “no” from a blank to list the day under days to fill in.
- **“None at all” keeps two answers too.** With sugary drinks, a ✓ would celebrate a slip.
- **One that stays blank keeps two answers too** (26 Dec, it was: no blank). With one tap, a “no” couldn’t be told from a blank. It is a choice of the creator; a new yes or no starts by counting as “no”. A forgotten yes can be added on any past day. When its maker wrote words of their own for both answers, such as “Office” and “Home”, both show as buttons, because an empty circle wouldn’t say “Home”.

### The streak

The streak counts the days you opened the app and logged at least one thing. It rewards the habit of coming back: once you have logged one thing, the rest is easy.

- The first thing logged on a day closes that day’s circle with ✓. A second or a tenth changes nothing, and there is no “2 more to go”.
- Any answer counts: a value, a +1, a yes, or a “no” pressed on purpose. Only opening the app, or skipping something, doesn’t.
- The day is the user’s day, which starts at 4:00 for everyone, like every day in the app. Logging at 1:00 still counts for the day before.
- It has to be that day’s log, on that same day. Past days can always be filled in, but doing it counts for no day: the streak builds a daily habit, not a pile of catching up.
- After a day away it starts again at 1 and shows the best one. It never warns and never blames.
- Its line says “Days you logged something”. “Days fully logged in a row” stays as a record in Stats, and each goal keeps its own streak.

### The bar

The same bar serves every metric that uses one.

| Piece | Value |
| --- | --- |
| Line | 16 px high, fully round; the track colour, filled with the main colour up to the handle (25 Dec, it was 4 px) |
| Handle | Small and solid, in the main colour with a white ring, inside its 44 px to press (26 Dec, it was a 32 px circle) |
| Ends | The lowest and highest value under each end, 12 px, quiet text, with the unit if there is one. The goal, if it is on the rating itself, is a line across the bar, with its words between them |
| Width | The whole panel, with − and + at its ends, one step each. Pressing the number types it |
| Touch area | 44 px high, though the line is thin |
| Before it is touched | Grey handle in the middle, no fill |
| Keyboard focus | A 2 px outline round the handle; ← and → move one step |

- **No average on it.** The average stays in the row’s second line.
- The value shows large above it and changes while the handle moves. “Done” saves it and closes the row.
- The handle stops at each step of the metric.

**In the creator,** “Limits and step” has the lowest, the highest and the step, then “How it looks on the Log”: **Bar**, **Number** (typed, or − and +) or **Buttons** (up to 7 values). An amount with a lowest and a highest limit can choose Bar or Number too.

- One choice comes already picked. For a rating: Buttons up to 7 values, Bar from 8 to 41, Number above that. For an amount: Number.
- Changing it later only changes how the question looks. No logged value and no goal changes.

*(Not copied here: The screens for a new metric: name, answer, how it looks on the Log, goal and save.)*

Sketch: a new metric, screens 1 to 4.

### Menus

Decided 27 Dec. A category with one metric had a menu that covered that metric’s whole row, had no title and offered one choice, so it was taken for the metric’s own.

- **Every menu begins with whose it is:** a metric’s ring or drawing, its name and its line, with its description under them; a category’s dot, its name and “Category · 2 metrics”; an event’s title and date; the day, for the day’s menu.
- **A metric’s menu:** Edit, History, See in Stats (what pressing the ring does), Skip or Ask again, Pause… or Resume, Archive, Delete…. One function decides the choices, wherever the menu opens. In Settings there is no day, so Skip isn’t there, and Move up and Move down are.
- **A category’s menu:** New metric here (the creator with that category filled in: it wins over a template’s own group), Change name and colour, Put its metrics in order, Pause its metrics… or Resume, Archive with its metrics, Delete…. “Other” has no Archive and no Delete.
- **“⋯” at the end of the line.** With a mouse it shows while the row or the category’s line is pointed at, has the focus or has its menu open, and always on an open row, where the name closes the row. With a finger there is no “⋯”: the name opens the menu. The name opens it with a mouse too. Its place is kept, so nothing moves when it shows.
- **Where it opens:** under its “⋯”, or under the name when that was pressed, and never over the name of what it is about.
- **A closed menu takes no press,** from the first frame. The same goes for any panel, list, sheet or message that is leaving.

![The menu of a metric and of a category, each with its title](design/session-3b/menus.jpg)

### The calendar

Decided 27 Dec. One part, `parts/Calendar.tsx`, in every place that asks for a date. The browser’s own is nowhere.

- **A month:** Monday first, the chosen day filled, today with a ring, the days that can’t be chosen pale and off, arrows, and “Today”. The month’s name opens the twelve months of a year, with arrows by year, and only the months that can be chosen.
- **On the Log,** a small amber dot under each past day that “Days to fill in” lists, from the same function, worked out for the month on screen. A line under the calendar says what the dot means, only when there is one. The Log has no first day to choose: any past day can be filled in. In other places there are no dots.
- **In a form,** a field to type in or to open. It reads “22 dec 2026”, “22/12”, “22.12.26”, “2026-12-22”, “today” and “yesterday”, in the page’s language, the day always first. With no year it is the last such day that can be chosen, or the next one where the date is to come. What it understood shows as the field is left. What it didn’t stays there, with the reason in words, and the form doesn’t save it.
- **On a laptop** it opens beside its button, inside the window, over a dialog too, and never over the button. On a phone it comes up from the bottom, with the sheet part.
- **Keys:** arrows by day and by week, Page Up and Page Down by month, with Shift by year, Home and End for the week, Enter to choose, Esc to close with the focus back. For a screen reader it is a grid, each day said in full.

**Two dates in Stats** share one calendar, two months wide on a laptop and one on a phone:

- The first press is “From” and clears what was picked; the second is “To”. A second press before the first becomes the new “From”. The same day twice is one day.
- The days between have a soft band, which follows the mouse before the second press.
- “From” and “To” can be typed. A “From” typed after the “To” empties the “To”. They never swap.
- **Stats changes only with “See 16 days”,** which counts them as they are picked. Esc and a press outside change nothing.
- “From an event” has the last 3 events, and the rest behind “More”. One gives the “From”, and “To” is today until another is picked. After a “From”, the row says “To an event”.
- The box in the main colour is the one the next press gives. Pressing a box chooses it.

![A month on the Log, the months of a year, a date in a form, and two dates in Stats](design/session-3b/calendar.jpg)

### The creator, and the card that edits

What each step asks is in [`metric-creator.md`](metric-creator.md). How it looks:

- **The frame:** the name and ✕ above; four bars with the step’s words under them, and a step already reached can be pressed; the page’s colour behind white cards; “Back” and the main button always in view at the foot. On a phone it fills the screen.
- **Name:** one field that searches the templates and names a metric of your own. The templates are cards in two columns by group, pressed whole. With something typed, the main button is “Create “Guitar””.
- **Answer:** four cards, two by two, each with a small still drawing. The details of the chosen one open in one card under them. “Try it” is the real row of the Log and stores nothing. Limits, step and the words at the ends are behind “Limits and step”, which opens by itself when something in it is wrong.
- **Goal:** five cards say what the person wants, and one sentence says how. See “Goals” there.
- **Save:** the preview, “What if you log nothing one day?”, how it looks (category and icon), Important, and “Colour, first day and more”. Eight icons are in view: the chosen one, then those whose words match the name, then the list’s own order.
- **Editing is a card,** with a line each for the name, the answer, the goal, a day with nothing logged, the category with its icon and colour, and the rest. A line opens that part alone. A changed line shows before and after, and the button counts them: “Save 2 changes”.

![The steps Name and Answer](design/session-3b/creator-name-answer.jpg)

![The Goal step: five cards, four ways to count](design/session-3b/creator-goal.jpg)

![The Save step, and the card that edits a metric](design/session-3b/creator-save-edit.jpg)

### Timeline

Decided 27 Dec.

- **Above:** “Timeline”, a button that opens the search, and “New event”. Then one row of tags, “All” first, several at once. On a phone it scrolls sideways and is cut at the edge, so it shows that there is more. The number of events is beside each month, and beside the search while something is filtered.
- **An event:** its day, title, text, and its tags as dots with words. “⋯” has Edit, See that month in Stats, and Delete. It is there with a finger too, as nothing else opens it.
- **New event and Edit are the same form:** a panel at the side on a laptop, a sheet on a phone. Closing it with something typed asks first.
- **Deleting an event** is done at once, with Undo in the message.
- **The month in numbers** shows 3 metrics with their change from the month before: the important ones first, then in the person’s order, and only those with something logged that month. A press opens all of them, by category. A month still running compares with the same days of the month before, closed and opened alike, and the table says which days they are.
- With no events: one line and the button.

![Timeline, its form and the menu of an event](design/session-3b/timeline.jpg)

### Settings

Decided 27 Dec.

- **The first page is short:** the four palettes, light or dark, text size and language in view. Then a line for each of Metrics and categories, Lists, Paused, Archived, Deleted, Export and Import, with how many there are and the day the next one is erased, or “None”. “Your data stays on this device” closes it.
- **Each line opens a screen of its own,** with the way back, an address (`#settings&screen=metrics`) and the browser’s Back. On a phone, Archived and Deleted share a line and a screen.
- **Metrics and categories:** a search, “New metric” and “New category”, a card per category, a line per metric with its goal in words. The order changes by dragging the handle, or with Move up and Move down in “⋯”. Everything else is in “⋯”.
- **Lists:** each with its metrics in words, and “⋯” with Edit, Move up, Move down and Delete (at once, with Undo). Editing one is a sheet: its name, then the metrics, the chosen ones first and in their order.
- **Paused** has Resume, until when, and “Pause everything…”. **Archived** has “Use again”, and “⋯” with History and Delete…. **Deleted** has the day each is erased, and Restore; a deleted category keeps its metrics under it.
- **The lines between rows** are 1.5 px, in one colour, `--row-line`, on every list of the app.

![Settings, and its screen of metrics and categories](design/session-3b/settings.jpg)

![Lists, editing one, archived and deleted](design/session-3b/settings-lists.jpg)

### History, deleting and pausing

Decided 27 Dec. The three use the sheet part.

- **History:** each change with its icon, its date, before and after, and Undo. What Undo will do is said first, in the same sheet.
- **Deleting is one question,** with the name typed: what goes, counted, and the day it is erased; “Archive instead” as the choice that stands out; the export. Delete is off until the name matches, and Enter doesn’t delete before that. With nothing logged it is done at once, with Undo. ADR 0025 replaces the two questions of ADR 0019.
- **Pausing:** Today, A week, A month, Until I resume, or two dates. Under them, the day it comes back, and that what is logged meanwhile still counts in the averages. The first and the last day are inside the pause: a week from the 27th ends on the 2nd, and a month from 27 December ends on 26 January.

![History, the question of a delete, and a pause](design/session-3b/history-delete-pause.jpg)

### The app’s own questions

Decided 27 Dec, built in S3b.6. Nothing asks with a dialog of the system. The app’s own question is a sheet: the button that does it is named by what it does (“Discard”, never “OK”), the safe one has the focus, and Esc is the safe one. While it is open nothing behind it changes, not the day, the view or the row, and what was asked is done with what it was asked about, or not at all. Only closing the window or the tab keeps the browser’s, which can’t be changed.

- **The browser’s Back, with a sheet or a question open, is its Esc:** that one closes, and the page under it stays where it was.
- **Esc asks each time,** however many times in a row it is pressed. A search with something in it is emptied first.
- A press beside a question does nothing.

**One sheet at a time.** Only the calendar and a question may stand over another one.

![The Goal step, Timeline, Settings and the calendar on a phone](design/session-3b/phone.jpg)

## Parts and movement

There is one version of each part, seen together on one page that only developers open (step R.3).

| Part | States |
| --- | --- |
| Button: main, soft, outlined (the way back beside a main one), text, danger | Resting, pointed at, pressed, keyboard focus, off, saving |
| Field | Resting, focused, wrong with a sentence, off |
| Tick (yes or no) | Empty with an outline, full with ✓ |
| Calendar, and a field for a date | Resting, a day pointed at, chosen, today, off, with a dot, keyboard focus; the band between two dates |
| Switch, chips, choices | Off, on, keyboard focus |
| Ring | The six goal states, and empty |
| Card, sheet, menu | Resting; a menu’s row pointed at |
| Message | Notice, all done, done with Undo, not saved with Recover |
| List that opens | The app’s own look: round corners, the category’s dot where there is one, a check on the chosen one. It is the browser’s own `select`; where the browser can’t draw it, its own list stays |
| Bar | With a value, before it is touched, keyboard focus, off |

- Pointed at: `brightness(1.12)`. Pressed: `scale(.97)`. Off: 40% opacity.
- Keyboard focus is a 2 px outline in the main colour, 3 px away.
- A wrong field has a 2 px red edge, “!” and the reason in words.

![Buttons, fields, ticks, switches, chips, menus and messages in each state](design/parts.jpg)

Sketch: the parts and their states.

### Movement

Movement shows where something came from or what just changed. It never delays the next tap, and a new tap redirects one that is still running.

| What moves | How | Time |
| --- | --- | --- |
| Button pressed | Shrinks slightly | 120 ms |
| Section or day changes | A short fade and slide | 220 ms |
| Panel, list or sheet opens | Slides and grows from its place. An open row and the Timeline’s form only slide, so nothing in them changes size under a press | 300 ms |
| Card turns over in Stats | Turns in 3D round its vertical axis | 550 ms |
| Ring fills | Length and colour change together | 900 ms |
| Second ring, on reaching the ideal | Draws itself round the first | 900 ms |
| First thing logged that day | The day’s circle closes and the flame grows once | 500 ms |
| “All 9” of a card in Stats | The card widens and its neighbours make room | 300 ms |
| A row dragged | It follows the finger or the mouse, and settles where it is dropped. A line shows where it would land, with a dot on each side of the row, which covers the rest | 220 ms |
| A row that goes, or comes back with Undo | It fades and its room closes, or opens | 220 ms |
| A screen of Settings, a step of the creator | It slides in the way it was gone: forward from the right, back from the left | 220 ms |

- The curve is `cubic-bezier(.22, .8, .3, 1)`: quick at first, soft at the end.
- 3D is for movement only. A 3D bar or pie hides its value, so charts stay flat.
- **It never takes a press.** Every control works from its first frame, a new press redirects what is moving, and what is leaving takes no press.
- Only opacity and transforms move, and the length of a ring. Twenty quick presses on “+1” stay twenty.
- With “reduce motion” on, all of it is off and the card shows its back at once.
- Browser tools are enough: CSS transitions and the browser’s own animations. Not View Transitions: what they move gets no press while they run (tried 28 Dec, S3b.13).

## Icons

The app needs about 68 interface icons, and today it has none: every button uses a typed symbol (⋯ × ✕ ← ↑ ↓ ⠿ ★) or only words. The 65 metric icons are done and stay. Every name below exists in Lucide 1.96.0, the release the app already uses.

### Rules

- **One set:** Lucide only, copied into the code as SVG files. Each is drawn on a 24 × 24 grid with a 2 px line and takes the colour of the text beside it.
- **One meaning each:** an interface icon is never one of the 65 metric icons. That is why Edit is `square-pen` (not `pencil`) and Language is `globe` (not `languages`).
- **Words stay:** an icon alone is only for signs everyone knows: `x`, `chevron-left`, `chevron-right`, `ellipsis`, `plus`, `minus`, `arrow-up`, `arrow-down`, `arrow-left-right`, `grip-vertical`. Every other icon has its word next to it.
- **Always a name:** an icon alone still has a name for screen readers, in English and Spanish.
- **Size:** 20 px in buttons and cards, 24 px in the bar. The area to tap is at least 44 × 44 px.
- **Licence:** Lucide is ISC, and the icons that come from Feather are MIT. Both notices already ship with the app (ADR 0017).

![Every interface icon with its Lucide name, by group, and the ones for later phases](design/interface-icons.png)

Every interface icon, drawn from Lucide 1.96.0. The last group is for later phases.

### Sections

| Where | Icon |
| --- | --- |
| Stats | `chart-column` |
| Timeline | `milestone` |
| Log | `notebook-pen` |
| Year goals, inside Timeline | `flag` |
| Profile | `user` |
| Settings | `settings` |
| Records, on the back of a card | `medal` |
| Days to fill in, on the notice | `calendar-search` |

### Moving around

| Where | Today | Icon |
| --- | --- | --- |
| Previous day | ‹ | `chevron-left` |
| Next day | › | `chevron-right` |
| Today, pick a day | words and the browser’s own icon | `calendar-days` |
| Open or close a section | the browser’s triangle | `chevron-down` |
| Back, in the creator, in a screen of Settings and in a sheet’s second page | ← | `arrow-left` |
| Close a dialog or a message | × and ✕ | `x` |
| A menu, and “More” | ⋯ | `ellipsis` |
| Drag a row | ⠿ | `grip-vertical` |
| Move up, move down | ↑ ↓ | `arrow-up`, `arrow-down` |
| Search events, templates, icons | words | `search` |
| Lists, on the Log and in Settings | words | `list` |
| Metrics and categories, the screen of Settings, and “Put its metrics in order” | words | `layout-list` |

### Answering, and changing a metric

| Where | Today | Icon |
| --- | --- | --- |
| Add: +, +1, new metric, category, list, level, event | + | `plus` |
| Take away; the no of two words | − | `minus` |
| Done, Yes, Saved | ✓ | `check` |
| Skip a metric or a day | words | `skip-forward` |
| Pause, Resume | words | `circle-pause`, `circle-play` |
| “Next: Journal”, after a habit | words | `corner-down-right` |
| Saving… | words | `loader-circle` |
| Edit; a metric’s name on the card that edits | words | `square-pen` |
| History | words | `history` |
| Undo | words | `undo-2` |
| Archive; “Use again” is its word alone | words | `archive` |
| Delete | words | `trash-2` |
| Restore a deleted one | words | `rotate-ccw` |

### Marks and states

| Where | Today | Icon |
| --- | --- | --- |
| Important | ★ | `pin` |
| Ideal reached | ★ (the same sign as Important) | `star` |
| Goal met | ✓ | `circle-check` |
| A limit that was passed (26 Dec, it was “Goal not reached” and nothing drew it), and “none at all” after a slip (27 Dec) | ↓ | `circle-exclamation-point` |
| “Stay between”, not met (27 Dec) | ↓ | `minus` |
| In progress | words | `hourglass` |
| Nothing logged | words | `circle-dashed` |
| Streak | words | `flame` |

Important and Ideal share a star today and mean different things. Ideal keeps the star, and Important gets `pin`. The signs ↑ ↓ ⇊ of the ring become `arrow-up`, `arrow-down` and `chevrons-down`.

### The creator

| Choice | Icon |
| --- | --- |
| Yes / no | `toggle-right` |
| Amount | `hash` |
| Rating | `sliders-horizontal` |
| Levels | `chart-no-axes-column-increasing` |
| No goal, just observe | `eye` |
| Reach | `arrow-up-to-line` |
| Stay under | `arrow-down-to-line` |
| Between | `unfold-vertical` |
| Total | `sigma` |
| Average | `equal-approximately` |
| Number of days | `calendar-check` |
| None at all | `ban` |
| A metric’s goal, its line on the card that edits (27 Dec) | `crosshair` |

The card that edits shows the answer with the icon of its kind, a day with nothing logged with `circle-dashed`, the category, icon and colour with `palette`, and “More” with `ellipsis`. The pictures of session 3b draw some of these with `pencil`, `target` and `star`: the first two belong to metrics, and the star is the ideal’s alone. `flag` is kept for Year goals.

### Stats, Timeline, Settings and messages

| Where | Icon |
| --- | --- |
| Chart over time, and “See in Stats” | `chart-line` |
| Show as table | `table` |
| What moves together, compare two | `chart-scatter` |
| Swap the two metrics | `arrow-left-right` |
| Going up, going down | `trending-up`, `trending-down` |
| An event’s tag | `tag` |
| Palette; a metric’s colour | `palette` |
| Light or dark | `sun-moon` |
| Language | `globe` |
| Text size | `a-large-small` |
| Export, import | `download`, `upload` |
| Your data stays on this device | `shield-check` |
| Something to know | `info` |
| Something is wrong | `triangle-alert` |

### The 65 metric icons

The user picks one of these for a metric, by searching a word in English or Spanish. Pictures of all 65.

| Theme | Icons |
| --- | --- |
| Sleep and rest (3) | `moon`, `bed`, `alarm-clock` |
| Body and sport (10) | `dumbbell`, `footprints`, `person-running`, `person-cycling`, `person-swimming`, `heart-pulse`, `weight`, `pill`, `trophy`, `target` |
| Food and drink (6) | `utensils`, `apple`, `carrot`, `salad`, `glass-water`, `droplet` |
| Mind and mood (7) | `face-slightly-smiling`, `face-neutral`, `face-slightly-frowning`, `brain`, `heart`, `zap`, `leaf` |
| Study and work (8) | `book-open`, `graduation-cap`, `pencil`, `briefcase`, `laptop`, `languages`, `eighth-notes`, `guitar` |
| Home (5) | `house`, `spray-can`, `shirt`, `cooking-pot`, `sprout` |
| Outdoors and travel (5) | `sun`, `tree-pine`, `mountain`, `plane`, `car` |
| Screens (4) | `smartphone`, `tv`, `monitor`, `gamepad-2` |
| Money (4) | `wallet`, `piggy-bank`, `coins`, `shopping-cart` |
| People and pets (5) | `users`, `phone`, `baby`, `dog`, `cat` |
| Time (3) | `clock`, `timer`, `calendar` |
| Cut down (5) | `coffee`, `wine`, `beer`, `cigarette`, `candy` |

### The 16 templates

| Group | Template and icon |
| --- | --- |
| Body | Sleep `moon`, Exercise `dumbbell`, Steps `footprints`, Water `glass-water`, Weight `weight` |
| Mind | Mood `face-slightly-smiling`, Energy `zap`, Stress `brain`, Meditation `leaf` |
| Habits | Reading `book-open`, Study `graduation-cap`, Time outdoors `tree-pine`, Screen time `smartphone` |
| Cut down | Alcohol `wine`, Smoking `cigarette`, Coffee `coffee` |

### For later phases

| Phase | Icons |
| --- | --- |
| Breaking habits | `cigarette-off`; a sign for money saved, as `piggy-bank` is a metric icon |
| New charts | `grid-3x3` for a calendar of the year, `file-text` for a PDF report |
| The game | `sparkles`, `award`, `gift` |
| Accounts and sync | `user`, `log-in`, `log-out`, `lock`, `cloud`, `cloud-off`, `refresh-cw` |
| Reminders | `bell`, `bell-off` |
| Sharing | `share-2` |

The app’s own logo (a line of days rising to today’s dot) is not from Lucide. The redesign can keep it or draw it again in the new colours.

## Everything the app has today, and where it goes

This is the safety list: a feature may only disappear if it is under “Deleted”. **Drawn** means the sketch shows it. **To draw** means it stays and still needs a picture.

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
| Chart over time, 7-day average, goal and ideal lines, events | Main chart | Drawn |
| Week, Month, Year, All, with arrows and a date | Main chart | Drawn |
| Last 3 and 6 months | Main chart, beside Week, Month, Year and All, all in view | Built in R.5b. “12 months” went in S3a.8a |
| Group by day, week or month | Its own choice, beside the range | Drawn |
| Compare two metrics | “Compare with…”, beside the metric | Drawn |
| Explain this pair | Below the comparison | To draw |
| Lowest and highest day as a band, weekends shaded | Main chart, by week or month | Weekends drawn; the band to draw |
| Reading one day: value, average, skipped, paused, left blank | Tap the chart | Drawn; skipped, paused and left blank have a first drawing |
| A metric measured another way before: the mark and “show those days” | Main chart | To draw |
| Show as table, with a way to edit each day | Behind “Show as table” | To draw |
| Card per metric: figure, goal, small chart | Cards | Drawn, for any range |
| Change against the period before | On the card and under the main number | Drawn |
| Periods met: “3 of 4 weeks” | On the card | Drawn |
| Days with nothing logged, and how many were skipped | One quiet line under the main chart | To draw |
| What moves together, same day or the day after | What moves together | Drawn |
| All pairs, the grid | “See all” in What moves together | To draw |
| One pair in detail: dots, how sure, what it could mean, the checks for weekends and drift | Tap a pair | Drawn; the checks for weekends and drift to draw |
| By weekday | By weekday | Drawn |
| The sentences under By weekday | The sentence above the bars, and the list beside them | Drawn |
| Archived metrics | Their own cards, last, with the word | Built in R.5c |

### Records

| Today | Where it goes | State |
| --- | --- | --- |
| Best and worst day, week and month; days in a row; periods at the goal and the ideal | The back of each card, then “See all” | Drawn |
| Slips, last time, days without, days by level, steadiest week, most in a week or month | “See all”, by kind of metric | Built in R.5c |
| Records of one year or of all time | A choice on the opened card | Built in R.5c |
| Days fully logged in a row | A card called Logging in Stats | Built in R.5c |

### Log and missing days

| Today | Where it goes | State |
| --- | --- | --- |
| Any past day, arrows and date | Top of the Log | Drawn |
| Lists | Chips above the categories | Drawn |
| “Morning hides 2 still to answer”, Show all | Under the chips | To draw |
| Important metrics first, with their mark | In the row | Drawn |
| Each card’s menu: Edit, History, Skip, Pause, Archive, Delete | Tap the metric’s name; the same menu | Menu drawn; opening it from a row to draw |
| Pause a category or everything; Resume | The category’s menu, and the foot of the Log | Drawn in 3b |
| Skip this day, ask for it again | Foot of the Log | Drawn, without “ask again” |
| “Next: Journal”, after a habit | Under the row just answered | To draw |
| Delete this day | The day’s menu at the top | To draw |
| Typing the total of a +1 metric | Press the total | To draw |
| Hints: taps still being saved, kept from another day, outside its limits | In the row | Built in R.4c. Undo +1 is the total of the pill since session 3a |
| Saved, not saved, Retry | Foot of the Log, or the top bar on a laptop | Saved drawn; the rest to draw |
| Days to fill in, Skip, Skip all, Nothing to add | The notice on the Log | Drawn |
| Skipped days, to ask for them again | At the end of the opened notice | To draw |

### Timeline, Settings and the rest

| Today | Where it goes | State |
| --- | --- | --- |
| Events, tags, search, the month in numbers | Timeline | Drawn in 3b |
| Editing and deleting an event | The event’s “⋯”, and the form | Drawn in 3b |
| Light or dark, text size, language | Settings, the first page | Drawn in 3b |
| Metrics and categories: order by dragging or Move up and Move down, colour, rename, pause, archive | Settings → Metrics and categories; a category’s own menu on the Log | Drawn in 3b |
| Lists: make, order, delete | Settings → Lists | Drawn in 3b |
| Paused metrics | Settings → Paused, and their rows on the Log | Drawn in 3b |
| Archived and deleted, with Restore and the day each is erased | Settings → Archived, Settings → Deleted | Drawn in 3b |
| Export and import | Settings → Export, Settings → Import | Drawn in 3b |
| Creating a metric, its goals and its icon | New metric, 4 steps | Drawn in 3b |
| Editing a metric, and what it changes in the past | The card that edits, with “Before saving” | Drawn in 3b |
| The line “this is a demo” with “Start my own” | Above every section | To draw |
| History and Undo | History | Drawn in 3b |
| Deleting, “Archive instead” | One question, with the name typed | Drawn in 3b |
| Colour for each metric | Everywhere | Drawn: the icon, in the category’s colour or the metric’s own |

## What the code needs

Most of the redesign is drawing. The calculations behind the charts, records, goals and missing days exist and stay. Only the four pieces below need new logic or new data.

| Piece | What exists | What is new |
| --- | --- | --- |
| The ring | Final judgement: met, missed, undecided or still open (`metrics/goals.ts`) | A module with no screen in it that gives each goal its fill, pace and state on any day, with one test per kind of goal |
| The streak | Which days have something logged (`loggedAtAll`) | One small row per day on which the user logged something |
| How a rating or amount is answered | The Log picks buttons or a slider by the number of values | Bar, Number or Buttons, saved with the metric |
| The palette | Six settings: style, two palettes, accent, cards or rows, font | One setting with four values |

### New data

- **A row for the streak is needed** because the app stores which day a value belongs to, not on which day you wrote it. ADR 0013 forbids working out a day from the time a row was created.
- **It can’t reuse the whole-day mark** in `day_marks`: that row’s id allows only one mark per day, and “skipped” already uses it.
- **How the metric is answered** and the streak’s row change the data model, from version 3 to 4. They should go in the same step.
- **Real data stays in the installed app until 0.7.0.** During the rebuild, a new version of the model refuses an older database instead of converting it. Anything logged in the development app would be lost at that step.

### Work step by step

The build runs in sessions of Claude Code, with Tiago’s check between them. The first is the longest.

1. **Session 1:** R.1 to R.4, the first days of a new user with the welcome screen, then the first half of R.5: the main chart, and the cards with their records.
2. **Session 2:** what the check found, then the rest of R.5: Months at a glance, By weekday, How your metrics move together.
3. **Session 3a:** what the check of session 2 found: the Log saves with “Done”, a day with nothing logged, the year, the levels, two picked dates and the “i”.
4. **Session 3b:** R.6, R.7 and R.8.

The names follow the engineering plan. Each step is one issue and one pull request, or is split if it is too big.

| Step | What it does | Done when |
| --- | --- | --- |
| R.1 | Settles the open questions; the text becomes `docs/specs/design.md`, with the new ADR | Nothing under “Open questions” changes the base |
| R.2 | Tokens: four palettes, neutrals, goal states, Inter, corners, spacing. Old looks go | 8 looks pass the contrast tests |
| R.3 | Parts and interface icons | A page for developers shows every part in every state |
| R.3b | The ring: first its calculation, with no screen in it, then its drawing | Every kind of goal has a test for each state, and no streak or record changes |
| R.4 | The bar with its four buttons and a place for Profile, then the Log: rows, answering, the notice for missing days, the streak, the new data | A day can be logged by phone, mouse and keyboard |
| R.5 | Stats: main chart, cards that follow the range, records behind them | Everything in the safety list for Stats and Records is reachable |
| R.6 | Timeline, Settings, creator, History, delete, welcome | The rest of the safety list is reachable |
| R.7 | Movement | “Reduce motion” turns all of it off |
| R.8 | Final check: accessibility, Spanish, 360 px, 200 metrics, real devices | Every row of the safety list is ticked |

### Tests that change

- `style.test.ts` and `e2e/colors.spec.ts` go from 21 looks to 8.
- `e2e/tabs.spec.ts` goes from six tabs to four (five with Profile, later), and the old addresses of Records and Missing data lead to Stats and the Log.
- `e2e/sweep.spec.ts` gets the new screens and dialogs.
- The tests of Settings lose the six deleted choices.
- The words in `en.json` and `es.json` change together.
- The script in `index.html` that sets the look before the page draws reads the new setting.

### Speed

One Stats load with 200 metrics over 12 months took 4.4 s in the plan’s last measure. The new cards must not make it worse, so draw the back of a card only when it is turned.

## Conflicts, open questions and what is left to draw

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
| Timeline, Settings and the creator before session 3b | Their old layout with the new colours, font and parts. They look unfinished, and that is expected |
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
- [ ] Up to how many values does a rating start with the bar? This document says 21, and Number above that. Since 24 December the templates Mood, Energy and Stress have 37 (1 to 10 in steps of 0.25), and Tiago wants them with a bar. The proposal: the bar up to 41 values, tried with a finger on a phone in step R.4.

### Left to draw before building

In the order of the steps. Each is drawn just before it is built:

1. **R.2 and R.3, the base:** the parts of the first sketch again, with the new shadows, the category colours and the hover styles; and the message, in its four tones.
2. **R.3b, the ring** in its other forms: the needle, the emptying ring and the “none at all” ring.
3. **R.4, the Log:** the sections of the first sketch in the new look; the folded category; the menu of a row and its hints; “Next: Journal”; a paused and a skipped row; the day’s menu; pausing from one day to another; “Not saved, retry”.
4. **R.5, Stats:** the kinds of metric with a first drawing below, once approved; the grid of all pairs; the table; the band of lowest and highest; archived metrics; a metric measured another way before; the line about days with nothing logged; the range of this year; records of one year; the card “Logging”.
5. **R.6, the rest:** drawn on 27 December, in `design/session-3b/`. The welcome screen and the demo line keep what sessions 1 to 3a gave them.
6. **Later phases:** Profile, Timeline’s switch between events and goals, quitting, the new charts, the game.

### What today’s app does and the new design doesn’t show yet

Found on 24 December by opening the app of today (`main` at #213) on its demo and going through every section, menu and dialog. The working sketch of Stats has 10 metrics, all with weekly goals; the demo has 23, with every kind of answer and goal.

| Where | What is missing | First idea |
| --- | --- | --- |
| Stats | Metrics with levels: sleep quality, alcohol, anger | First drawing below. The same calendar; the higher the level, the fuller the dot |
| Stats | “None at all” goals, with slips and their streak | First drawing below. With the goal, clean days joined by a band and each slip marked; with no goal, when it happened and how much |
| Stats | “Stay between”: weight from 70 to 75 kg | First drawing below. A soft band across the chart instead of a line |
| Stats | Days a goal doesn’t ask for: Monday, Wednesday and Friday, or every 14 days | First drawing below. Those days get a faint line, never a “no” |
| Stats | Monthly and yearly goals: steps on average each month | First drawing below. The sign is judged by month, and the card says “1 of 2 months” |
| Stats | Days with nothing logged, skipped and paused days, a metric measured another way before, archived metrics, the table | Marks for paused and skipped: first drawing below. A day with no value has no mark. The rest to draw: one quiet line under the chart, and the table behind a button |
| Log | A paused or skipped row, “Ask again”, “Next: Journal”, a value kept from another day, a value outside its limits | One line under the row’s name, never two |
| Log | “Morning hides 2 still to answer”, delete the whole day, “Not saved, retry” | The day’s own menu, and one message at the foot |
| Log | The slider’s number keeps the decimals of its step (7.00, 7.25) in a box of fixed width, so nothing beside it moves (#217) | Keep it in the new bar, and in every number that changes under a finger |
| Log | “This week” goes from one line to two when its average gains a decimal, so on a laptop a card with an ideal grows by 19 px | The row’s line goes on to a second one instead of losing words. While a row is open its room is kept, so nothing moves (25 Dec, it was: never wraps) |
| Dialogs | Pause from one day to another, for a metric, a category or everything | Drawn in 3b: a sheet with four lengths, or two dates |
| Dialogs | Editing a metric: from which day it applies, what changes, the past judged again | Drawn in 3b: a card with “Before saving” |
| Creator | The Step of an amount, new on 24 December (#215), Decimals that rise to fit it, and a step written as a time (0:15) | In “Limits and step”, with the decimals beside the unit |
| Timeline | The form of an event, new and edit | Drawn in 3b: a sheet on a phone, a side panel on a laptop |
| Settings | 23 metrics with six buttons each, categories, lists, archived and deleted | Drawn in 3b: one menu per row, and each long list on its own screen |
| Everywhere | The message with Undo, the demo line, “already open in another window”, a card that couldn’t be drawn | One part, the message, in four tones |
| Profile | Everything: nothing exists today | Waits for the game and the account, Phases 8 and 9 |

The first five rows change how a chart works, so they have a drawing already, approved on 24 December without the dotted “Not logged” mark. The rest is drawing with parts that already exist, made just before each step.

![Eight first drawings in dark: levels, alcohol with and without a goal, days not asked for, a band for weight, a monthly goal, paused and skipped days, and a folded category](design/first-drawings-dark.jpg)

First drawings of what the working sketch lacks, dark. The data is made up.

![The same eight first drawings in light](design/first-drawings-light.jpg)

The same drawings in light.

What the drawings follow, from the rules of today’s app:

- **Levels:** the outer ring means “answered”, so the lowest level, an empty circle, is never taken for an empty day.
- **“None at all”:** the big number is the days since the last slip. The streak keeps its own rule: one slip alone doesn’t break it, a second within 7 days or a third within 30 does, unless the goal is strict.
- **The same metric with no goal** has no green, no amber and no word such as “slip”.
- **A value kept from another day,** such as weight, is a dotted end of the line, because it was shown and not measured.
- **Paused and skipped** never look like a “no”.
- **A day with no value** has no mark at all, unlike in these drawings.

### What can still improve

- **Compare with the app.** Some things in today’s app may be better. Put each screen next to its sketch and keep the better one.
- **The Log is still long on a phone.** 17 metrics take about 1,900 px, a little over two screens. Folding a finished category helps as the day goes on, but not in the morning.
- **Green & amber gives a brownish shadow in light mode.** Try a lighter amber for the shadow only; the palette keeps its two colours.
- **Real devices.** Corners, the turning card and the bottom bar have to be tried on an Android phone, an iPhone and the Windows app.
- **Spanish** words are longer, so the bottom bar and the buttons need a check.
- **200 metrics:** the Stats cards and the metric list need a test at that size.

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

*(Not copied here: The first five goal states, and three options for the colour of the ideal.)*

Replaced: the first five states of the ring, and the three options for the ideal’s colour that Tiago chose from.

*(Not copied here: Earlier versions of the main chart, with dots on the line, bars, and squares in a calendar.)*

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
