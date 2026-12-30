# Life Stats: the design

What every screen looks like and why. This file is the general part: how to work, the look, what a ring says, the parts and the
icons. Each screen has a file of its own in `design/`. **Changing a screen needs this file and that one.**

| Changing | Read |
| --- | --- |
| The Log: a row, answering, “Done”, the streak, the days to fill in | [`design/log.md`](design/log.md) |
| How a ring is worked out, for each kind of goal | [`design/ring.md`](design/ring.md) |
| Stats: the range, two dates, the main chart, the “i” | [`design/stats.md`](design/stats.md) |
| How a number is drawn, on a card or in the main chart: amounts, yes or no, levels, a year | [`design/charts.md`](design/charts.md) |
| Whether a goal was met over a week, a month, a year or two picked dates | [`design/judging.md`](design/judging.md) |
| The cards of Stats and their records | [`design/stats-cards.md`](design/stats-cards.md) |
| Months at a glance, By weekday, How your metrics move together | [`design/stats-patterns.md`](design/stats-patterns.md) |
| Timeline: the events | [`design/timeline.md`](design/timeline.md) |
| Timeline: the year goals, their creator, their celebration | [`design/goals.md`](design/goals.md), and the rules in [`year-goals.md`](year-goals.md) |
| Settings and its screens | [`design/settings.md`](design/settings.md) |
| The creator, the card that edits, History, deleting, pausing | [`design/creator.md`](design/creator.md), and the rules in [`metric-creator.md`](metric-creator.md) |
| The welcome screen, the first days, the demo, a database of another version | [`design/welcome.md`](design/welcome.md) |
| A number that the app chose, such as “3.5 standard errors” | [`app-numbers.md`](app-numbers.md) |

- **The text wins over any picture or sketch.** Some were drawn before the last decisions. Among pictures, the newer wins: those of
  the [year goals](design/goals/README.md), then [session 3b](design/session-3b/README.md), then [3a](design/session-3/README.md), then [2](design/session-2/README.md), then the
  rest. The words of the “i” are in [`explanations.md`](design/session-3/explanations.md).
- **Sketches** are in [`design/sketch/`](design/sketch/README.md), as code to read for exact sizes and colours. Their numbers for
  colours, shadows, sizes and times are the ones that were copied. Their calculations are only there to draw with: the right ones
  are the app's.
- **Every number, name, unit and goal in a picture is an example.** The user chooses all of them.
- **If two sources disagree:** this document and the screen's file win over a picture, and the repository is right about what exists.
  The engineering plan, a private document, stays the place for phases, steps and rules.
- **How it got here,** what was tried and why it changed: [`docs/archive/design-history.md`](../archive/design-history.md). It
  isn't needed for new work.

## What it is for

- **Goal:** the app is understood without thinking, and logging a day takes less effort than today.
- **Function first:** the engineering plan says how each part works, and the design only shows it better. No drawing changes a rule; if a drawing needs one, the plan changes first.
- **Fluid:** the sections are always in view, and nothing makes you wait for the next tap.
- **Clear:** one glance says how each goal is going, by colour, sign and word together.
- **Beautiful charts:** they are what sets Life Stats apart, so they get the most care.
- **Honest:** a chart never draws something that wasn’t logged, and a missed goal is never shown as a personal failure.
- **The same everywhere:** phone and laptop use the same parts. Only the number of columns changes.

## How to work

1. **Function first.** The plan decides how a part works, and the design only shows it better. Before drawing or asking, look it up in the plan and in the code. If a drawing needs another rule, the plan changes first.
2. **Step by step, never everything at once.** One step of the plan, shown to Tiago, then the next.
3. **For each screen:** open it as it is, put it beside its drawing, list what the drawing lacks, draw that, and only then build it.
4. **Show it before moving on,** in light and dark, on a phone and on a laptop, in the four palettes.
5. **Ask everything at once,** with a proposal for each question, and only what the plan doesn’t answer.
6. **The rules of `CLAUDE.md` hold:** a short plan and Tiago’s OK before code, tests in every pull request, an ADR for each big decision, and never his real data. Use the demo.
7. **Language:** Tiago writes in Spanish and gets his answers in Spanish. Documents, code and commits are in English.

8. **Function comes first in time too.** A new feature is made first and designed then, in its own phase, with the same parts.
9. **Nothing disappears on its own.** If a step seems to need to delete something the app has, stop and ask Tiago.

**What was taken out on purpose,** and doesn't come back without Tiago's word: other styles, palettes, accents and fonts, and the
choice between cards and rows; “Week starts on” (the week always runs Monday to Sunday, and a goal on set weekdays keeps its stored
days); the coloured line on top of a card; “Jump to a category”; “Everything logged in this range”, the wide table at the end of
Stats, since “Show as table” and the export have it; the range “12 months”, since Year stays; and the button Undo +1.

## The new look

A palette changes two colours, main and second, and one or two goal colours that depend on them. Everything else stays the same. The rule is WCAG AA: 4.5:1 for text, 3:1 for graphics and outlines. Measured again on 24 December: the main colour is text only on the page and on cards, because on the grey control Blue & violet gives 4.43:1 and Coral & indigo 4.47:1. In light, the glow at the top of the page takes it down to 3.9:1 in the same two palettes, so a text button outside a card uses the text colour, and only its icon the main colour. A goal’s word is always in the text or quiet text colour, and only its sign takes the goal’s colour.

Links and text buttons use the text colour, with a line in the main colour under them. In light, a grey button on the page itself is
as light as a card, with a thin edge: that grey is almost the page's.

### What keeps it modern

These rules decide every doubt while building. If a screen breaks one, it isn’t finished.

- **One thing stands out on each screen:** the next thing to log, or the number you came to see. The rest is quieter.
- **Colour means something.** The page is neutral, with a very soft glow of the palette at the top. Colour is for the open section, the main action, the data and the goals, and never for decoration.
- **Large numbers, quiet labels.** Size and weight set the order, not boxes or lines.
- **Space separates before a line does.** No textures, no coloured edges, no card inside a card.
- **Everything answers at once.** What can be pressed shows it under the mouse: it rises or lightens, and a small label gives its number and what a press does. A press shows in 120 ms. One press on a tick, a word, a level or “+1” is stored at once; what is moved or typed waits for “Done”: see [`design/log.md`](design/log.md).
- **One sheet at a time.** A menu or a dialog never opens on top of another one; only the calendar and a question may stand over one.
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
- **Second** marks the ideal, except in Green & amber, and a pair of metrics that moves the opposite way. It is also in the page’s glow and, very faintly, at the foot of “So far”.
- Text on the main colour is `#FFFFFF` in light and `#141416` in dark.

- In Green & amber the main colour is a darker green in light and a paler one in dark, so a main button never looks like “Goal met”.
- **The logo's** line and dot are both in the main colour. The icon file doesn't change with the palette.

### The same in every palette

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Page | `#F3F3F6` | `#0B0B0E` | Behind everything |
| Card | `#FFFFFF` | `#1A1A1F` | Every surface that holds content. It fades by a hair from top to bottom: `#FFFFFF` to `#FCFCFE`, `#212127` to `#18181C` |
| Edge | `#E4E4EA` | `#2E2E35` | 1 px round each card. The lines between rows are `--row-line`: [`design/settings.md`](design/settings.md) |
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
- **The names stay,** so nothing stored changes: only the shades in `styles/tokens.css`.
- **A metric with a colour of its own** shows it in the same place, its icon.
- **Colour is never the only sign:** the name is always beside it.

![The eight category colours in light and dark, and how they look inside the ring in each of the four palettes](design/category-colours.jpg)

The eight category colours, and the icon inside the ring in each palette, light and dark.

- **The dot of a category is round,** everywhere it shows.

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
| Smallest: the bottom bar, axes, units and marks | 12 px |
| In the cards and the charts of Stats alone | 11 px |

Every size keeps `calc(Npx * var(--text-scale))`, so the text size setting still works.

### Shape and spacing

- **Corners:** card 24 px, bottom sheet 28 px, field 16 px, button and chip fully round.
- **Spacing:** 4, 8, 12, 16, 24 and 32 px. Cards sit 16 px apart on a phone and 20 px on a laptop.
- **Touch:** every target is at least 44 px high. Chips are drawn 38 px high and need a 44 px touch area.
- **Edges:** each card has a 1 px edge. In light its shadow has a layer tinted with the main colour; in dark, a soft shadow below and a thin light line on the top edge (`--shadow`). The main button and the chosen option go from the main colour to a slightly lighter or darker one.
- **Charts stay inside the padding.** A fill that touches a rounded corner looked like a stray shadow in the first sketches.

### Navigation and layout

The order is fixed on every screen: **Log, Stats, Timeline, Profile, Settings**. The app opens on the Log.

- **Phone:** a bar fixed at the bottom, with an icon and a word for each section. It starts with four, and Profile joins with the game and the account. Five is the final number: a new feature joins one of them instead of adding a button.
- **Laptop:** the same sections at the top, in the same order, with Settings as a small gear apart. The bar stays in view while the page scrolls.
- **The Windows app opens as large as fits on the screen without the taskbar,** up to 1280 × 860, and its smallest size shrinks with it.
- **The top of each screen** holds its title and at most two actions, such as the day or the year.
- **Later:** level, experience, badges and challenges fill Profile (plan, step 8.8), and the account joins them (Phase 9).
- **Timeline has two sides,** events and year goals, with a switch at the top. They share their tags, and a reached goal writes its event on the Timeline ([`design/goals.md`](design/goals.md)).

| Width | Log | Stats cards | Goals |
| --- | --- | --- | --- |
| Phone, 390 px | 1 column | 2 | 1 |
| Laptop, 1280 px | 2 columns | 3 | 3 |

The content is at most 1160 px wide. Nothing may scroll sideways at 360 px.

**The bar.** It is at the top from 641 px wide, and up to 640 px at the bottom, where a sheet also comes from the bottom edge.

- **On a laptop** the pill is in the middle and the gear at the end of the line, inside the 1160 px of the content. The
  gear is the one icon that stands alone without being in the list under “Icons”: its name shows when it is pointed at,
  and screen readers say it.
- **Icons are 20 px beside a word** at the top, and 24 px for the gear and on a phone.
- **On a phone the app's name isn't shown** once there is a bar: each screen has its own title.
- **Profile's place:** five words fit at 360 px in both languages at the usual text size. With the large text and in
  Spanish they don't, so its step has to look at that.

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

“Far behind” tells a little late from very late. The limit of half the pace is a first value, kept in one place in the code, to adjust
after real use. **On the Log, red means you can still do something, and grey that the goal can no longer be met.** In Stats a range that is over
can be amber or red too: see [`design/judging.md`](design/judging.md). The red of Coral & indigo is a crimson, so
a main button there never looks like an alarm, and the ideal of Green & amber is black or white because amber already means Behind.
How each one is worked out is in [`design/ring.md`](design/ring.md).

### Every number belongs to the user

The app never brings a target of its own. Whoever makes the metric chooses the answer, the unit, the step, the goal, the ideal, the period and the days, and can change them on any day. **Every amount, name and number of days in this document is an example**, and so is every one in its pictures.

- The ring reads only what the goal says: its target, its ideal, its period, and the days it asks for.
- A drawing must work for any goal the creator allows: once a week or every day, 1 or 100,000, with or without an ideal, in any unit, with 2 levels or 10.
- The numbers that do belong to the app are few, the same for everyone, and each kept in one place in the code: half of the pace for “far behind”, half of what was asked for red in Stats, the slips rule, the start of the day, and how many values a bar holds.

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
| Celebration | A sheet with its sign, its icon in a full green ring, its name, how it went and one button; the confetti, while it falls ([`design/goals.md`](design/goals.md), “A reached goal”) |
| List that opens | The app’s own look: round corners, the category’s dot where there is one, a check on the chosen one. It is the browser’s own `select`; where the browser can’t draw it, its own list stays |
| Bar | With a value, before it is touched, keyboard focus, off |

- Pointed at: `brightness(1.12)`. Pressed: `scale(.97)`. Off: 40% opacity.
- Keyboard focus is a 2 px outline in the main colour, 3 px away.
- A wrong field has a 2 px red edge, “!” and the reason in words.

![Buttons, fields, ticks, switches, chips, menus and messages in each state](design/parts.jpg)

Sketch: the parts and their states.

- **In light, a main button pointed at gets brighter by 1.06, not 1.12:** at 1.12 its white words fall to 4.28:1. A soft
  button goes a little darker instead, since a brighter grey is closer to the page. Dark keeps 1.12.
- What is wrong with a field is written in the text colour, with the red sign before it; the picture has it in red.
- The fourth tone of a message is “something is wrong”, with `triangle-alert`.
- A menu shows one at a time and closes with Escape, a press outside or a choice. A sheet comes from the bottom edge up
  to 640 px wide, and sits in the middle above that.

- **One part, `parts/Select.tsx`,** for the six lists: the metrics of Stats and of the pairs, “Comes after”, the category, the
  lists of the creator's sentences and the events of the dates. “Comes after” shows the metrics by category, with their
  icons, as the lists of Stats do.
- **“New category…” has a plus,** and a list on a line of its own keeps its width whatever is chosen.

- **What is on or off is a switch,** and its label presses it too. The weekdays of a goal are chips. The metrics of a list have the
  round tick of a yes or no, smaller, on a line of 44 px.
- **The second of two metrics** has its line in the palette's colour for a second line, and its words in a shade that reads at
  4.5:1: `#b84d1e` in Green & amber, light, and `#007b66` in Ink & mint, light. In the other looks one shade does both.
- **A message leaves the focus where the user has gone,** in an open menu or in a box to type in.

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
| Confetti of a celebration | It bursts from behind the ring, falls and fades. No piece takes a press | 1.9 s |
| A screen of Settings, a step of the creator | It slides in the way it was gone: forward from the right, back from the left | 220 ms |

- The curve is `cubic-bezier(.22, .8, .3, 1)`: quick at first, soft at the end.
- 3D is for movement only. A 3D bar or pie hides its value, so charts stay flat.
- **It never takes a press.** Every control works from its first frame, a new press redirects what is moving, and what is leaving takes no press.
- **A press belongs to what it began on** (28 Dec, S3b.15). If a button moves away under a pointer that stays still, it still gets the press, not what slid in there. A second press in the same place, while what the first one set off still moves, is of the same button: “All 9” pressed twice opens and closes.
- Only opacity and transforms move, and the length of a ring. Twenty quick presses on “+1” stay twenty.
- With “reduce motion” on, all of it is off and the card shows its back at once.
- Browser tools are enough: CSS transitions and the browser’s own animations. Not View Transitions: what they move gets no press while they run (tried 28 Dec, S3b.13).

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

- A pointer that leaves a button by itself takes its press with it.

### Menus

Decided 27 Dec. A category with one metric had a menu that covered that metric’s whole row, had no title and offered one choice, so it was taken for the metric’s own.

- **Every menu begins with whose it is:** a metric’s ring or drawing, its name and its line, with its description under them; a category’s dot, its name and “Category · 2 metrics”; an event’s title and date; the day, for the day’s menu.
- **A metric’s menu:** Edit, History, See in Stats (what pressing the ring does), Skip or Ask again, Pause… or Resume, Archive, Delete…. One function decides the choices, wherever the menu opens. In Settings there is no day, so Skip isn’t there, and Move up and Move down are.
- **A category’s menu:** New metric here (the creator with that category filled in: it wins over a template’s own group), Change name and colour, Put its metrics in order, Pause its metrics… or Resume, Archive with its metrics, Delete…. “Other” has no Archive and no Delete.
- **“⋯” at the end of the line.** With a mouse it shows while the row or the category’s line is pointed at, has the focus or has its menu open, and always on an open row, where the name closes the row. With a finger there is no “⋯”: the name opens the menu. The name opens it with a mouse too. Its place is kept, so nothing moves when it shows.
- **It is always seen whole** (28 Dec, S3b.16; before, it opened under or over its row and could be cut with nothing to say so). On a laptop: under its row if all of it fits there; over the row if it fits there; else beside the name, or the “⋯” when that was pressed, moved up or down until all of it is inside the window. It is never over the name of what it is about.
- **On a phone it is a sheet from the bottom,** with the same title. A touch beside it, Esc and Back close it.
- **It scrolls inside only when the window itself is lower than the menu.** Then the last choice in view is cut in half, so it shows that there is more.
- **A closed menu takes no press,** from the first frame. The same goes for any panel, list, sheet or message that is leaving.

![The menu of a metric and of a category, each with its title](design/session-3b/menus.jpg)

- **A menu is out of the page as soon as it closes.** Before, it folded for about a quarter of a second, and in that time it
  took the press meant for the row under it. So it opens with a movement and closes without one. The same for a press on
  any other part that folds (the table under the chart, the grid of all pairs): while it folds, it can't be pressed.
- **The “⋯” is for the mouse.** With the keyboard or a screen reader, the name of a closed row already opens the menu, so the
  “⋯” beside it isn't a second stop. On an open row, and on a category folded to one line, it is the only way in, so
  everyone reaches it, but not with a finger: there you close the row or unfold the category first.
- **A choice from an open row's menu closes the row first,** as pressing anything else does. What you had typed isn't stored,
  and the message offers “Recover”.
- **“Delete…” has its three dots** also when nothing is logged, where it deletes at once with Undo, as before.
- **A category's menu counts its metrics in use,** also when a list hides some of them.
- **“New metric here” in “Other”** makes a metric with no category, a template's too.
- **In a window as narrow as a phone, with a mouse,** the “⋯” is over the end of the words while the top of the row is
  pointed at, on an open row too. A place of its own there made a long name wrap as its row opened.
- **After a save, the focus goes to the metric's row only if you haven't pressed anything meanwhile.** It could come late and
  close a menu just opened.
- **Under, over, or beside.** Under and over it keeps clear of the bars, as before.
  Beside the name it does too, and goes over the bar at the top only in a window too low for both.
- **Beside, it keeps off the line under the name too,** where there is room. It can cover the row's own button and the rows
  around it: its title says whose it is.
- **A name with no room beside it,** in a low window under about 750 px wide, is covered: the menu is whole all the same.
- **If the page scrolls with a menu open,** the menu finds its place again and stays whole. Before, it went with its row.
- **“On a phone” is up to 640 px wide,** as for the calendar. A phone on its side has the menu beside the name; its window is
  lower than most menus, so there it scrolls, with the last choice in view cut in half.
- **In the sheet the focus starts on the title,** so Enter pressed twice doesn't choose the first thing.

### The calendar

Decided 27 Dec. One part, `parts/Calendar.tsx`, in every place that asks for a date. The browser’s own is nowhere.

- **A month:** Monday first, the chosen day filled, today with a ring, the days that can’t be chosen pale and off, arrows, and “Today”. The month’s name opens the twelve months of a year, with arrows by year, and only the months that can be chosen.
- **On the Log,** a small amber dot under each past day that “Days to fill in” lists, from the same function, worked out for the month on screen. A line under the calendar says what the dot means, only when there is one. The Log has no first day to choose: any past day can be filled in. In other places there are no dots.
- **In a form,** a field to type in or to open. It reads “22 dec 2026”, “22/12”, “22.12.26”, “2026-12-22”, “today” and “yesterday”, in the page’s language, the day always first. With no year it is the last such day that can be chosen, or the next one where the date is to come. What it understood shows as the field is left. What it didn’t stays there, with the reason in words, and the form doesn’t save it.
- **On a laptop** it opens beside its button, inside the window, over a dialog too, and never over the button. On a phone it comes up from the bottom, with the sheet part.
- **Keys:** arrows by day and by week, Page Up and Page Down by month, with Shift by year, Home and End for the week, Enter to choose, Esc to close with the focus back. For a screen reader it is a grid, each day said in full.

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

![A month on the Log, the months of a year, a date in a form, and two dates in Stats](design/session-3b/calendar.jpg)

### The app’s own questions

Decided 27 Dec, built in S3b.6. Nothing asks with a dialog of the system. The app’s own question is a sheet: the button that does it is named by what it does (“Discard”, never “OK”), the safe one has the focus, and Esc is the safe one. While it is open nothing behind it changes, not the day, the view or the row, and what was asked is done with what it was asked about, or not at all. Only closing the window or the tab keeps the browser’s, which can’t be changed.

- **Esc asks each time,** however many times in a row it is pressed. A search with something in it is emptied first.
- A press beside a question does nothing.

**One sheet at a time.** Only the calendar and a question may stand over another one.

![The Goal step, Timeline, Settings and the calendar on a phone](design/session-3b/phone.jpg)

- **The browser's Back, with a sheet, the creator or a question open, is its Esc.** It closes that one and the page stays. A
  phone does it that way by itself.
- **Leaving the Log with a save that failed still asks nothing,** because nothing is lost: the answer waits there with Retry.
  Only another day asks, because it would lose it.
- **A new day that begins behind a question waits for the answer.** “Delete this day” then deletes the day it named, and the
  new one opens.
- **The second press of a double one never answers** the question that the first one opened.
- **A message with Undo doesn't run out** while a sheet or a question is open over it. One said inside a sheet runs, and waits only for a question.
- **While the creator is saving, nothing closes it:** “Discard” over a save already on its way would say something untrue.
- **Each question says what is lost** under its title, and the ones that can't be undone say so.

## Icons

Every name below exists in Lucide 1.96.0, the release the app uses. “Today”, in these tables, is what stood there before the Redesign.

### Rules

- **One set:** Lucide only, copied into the code as SVG files. Each is drawn on a 24 × 24 grid with a 2 px line and takes the colour of the text beside it.
- **One meaning each:** an interface icon is never one of the 65 metric icons, but for `trophy`, which is also the sign of a reached goal. That is why Edit is `square-pen` (not `pencil`) and Language is `globe` (not `languages`).
- **Words stay:** an icon alone is only for signs everyone knows: `x`, `chevron-left`, `chevron-right`, `ellipsis`, `plus`, `minus`, `arrow-up`, `arrow-down`, `arrow-left-right`, `grip-vertical`. Every other icon has its word next to it.
- **Always a name:** an icon alone still has a name for screen readers, in English and Spanish.
- **Size:** 20 px in buttons and cards, 24 px in the bar. The area to tap is at least 44 × 44 px.
- **What stays typed,** because it is text and not a button’s sign: the arrow in “before → after”, the × between two metrics’ names and in “× per week”, and “+1”, which is a number.
- **The files have the names of the release.** Six of the names below are kept there only as an alias: the table is in `web/src/icons/interface/README.md`.
- **A chevron** is down while closed, and up while open.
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
| Days to fill in, on the notice; with only goals, `flag` | `calendar-days` |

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
| Pause, Resume; abandon a goal, and take it up again | words | `circle-pause`, `circle-play` |
| “Next: Journal”, after a habit | words | `corner-down-right` |
| Saving… | words | `loader-circle` |
| Edit; a metric’s name on the card that edits | words | `square-pen` |
| History | words | `history` |
| Undo | words | `undo-2` |
| Archive; “Use again” is its word alone | words | `archive` |
| Delete | words | `trash-2` |
| Restore a deleted one; do a goal again | words | `rotate-ccw` |
| Give a goal more time, and its dates | words | `calendar-days` |

### Marks and states

| Where | Today | Icon |
| --- | --- | --- |
| Important | ★ | `pin` |
| Ideal reached | ★ (the same sign as Important) | `star` |
| Goal met | ✓ | `circle-check` |
| A limit that was passed (26 Dec, it was “Goal not reached” and nothing drew it), and in Stats “none at all” after a slip (27 Dec) | ↓ | `circle-exclamation-point` |
| “Stay between”, not met (27 Dec) | ↓ | `minus` |
| In progress; a goal that is out of time or has just started, and its reminders | words | `hourglass` |
| A reached goal | none | `trophy` |
| Abandoned goals | none | `circle-pause` |
| Nothing logged | words | `circle-dashed` |
| Streak | words | `flame` |

Important and Ideal shared a star and mean different things: Ideal keeps the star, and Important has `pin`. The signs ↑ ↓ ⇊ of the ring are `arrow-up`, `arrow-down` and `chevrons-down`.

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

The card that edits shows the answer with the icon of its kind, a day with nothing logged with `circle-dashed`, the category, icon and colour with `palette`, and “More” with `ellipsis`. The pictures of session 3b draw some of these with `pencil`, `target` and `star`: the first two belong to metrics, and the star is the ideal’s alone. `flag` is for Year goals.

The card that edits a goal has `crosshair` for its number, `calendar-days` for its dates, `hourglass` for its reminders, `palette` for its tag, icon and colour, `info` for why, `milestone` for the Timeline and `hash` for how it is measured.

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

## What later phases bring

Each is made first and designed in its own phase, just before it is built, with the same parts.

| Built in the Redesign phase | Later, designed first in its own phase |
| --- | --- |
| Colours, type, shape and every shared part | Year goals: the goals side of Timeline, and its form |
| The bar: Log, Stats, Timeline and Settings, with a place kept for Profile | Phase 6: quitting, with its live counter, milestones and money saved |
| The ring and its calculation | Phase 7: year in pixels, heatmaps, analytics per category, daily score, summaries, PDF report |
| The Log, with its notice and its streak | Phase 8: level, badges and challenges, in Profile; celebrations |
| Stats with everything it has today, and records behind the cards | Phases 9 to 12: account and sign-in, in Profile; sync state, widgets, reminders, support |

- **Still to try:** Green & amber gives a brownish shadow in light mode, so a lighter amber for the shadow only; and real phones, since
  corners, the turning card and the bottom bar have only been tried in a browser at a phone's size.
