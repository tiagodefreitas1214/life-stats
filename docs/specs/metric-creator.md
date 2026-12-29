# Metric creator and lifecycle

Design of step 5.1, 22 Dec 2026. Anyone can create a metric in four short screens, change it at any time, and never lose a value they logged.

How a screen looks is in [`design.md`](design.md) and its files: where this one says something else about it, they win.

## The creator

**Where it opens:** "New metric" on the Log and in Settings → Metrics and categories, which lists every metric, and "New metric here" in a category's menu, with that category filled in. "Edit" and "History" are in each metric's menu, wherever it opens. Editing is a card of its own ("The card that edits", below). "Back" never loses what was typed, and closing with something typed asks first.

Since 27 December 2026 (session 3b of the Redesign) the four screens are the steps **Name, Answer, Goal and Save** of one frame, drawn in [`design/creator.md`](design/creator.md) under "The creator, and the card that edits". Where this file says "screen 4" about a new metric, it is the step Save; about editing, it is the card.

| Screen | What it asks | What the app does |
|---|---|---|
| 1. What do you want to track? | One word in one field, which searches the templates in both languages and is also the name | Shows the templates as cards, pressed whole, then "Create "Guitar"" with that word as the name. If the metric already exists, is archived or is deleted, it offers to open or restore it |
| 2. How will you answer each day? | One of four answers, each a card with a small drawing | Asks only the details of that answer, and shows one real row of the Log to try, which stores nothing |
| 3. What do you want to reach? | "No goal, just observe" is selected; or a card and one sentence to fill in | Offers only the cards and the ways of counting that fit the answer, and shows how the goal will look on the Log, on a made-up day |
| 4. Preview and save | Nothing: every field is already filled in | Shows the Log card and one line of Stats in plain words, such as "average 7.2 h a day" |

Fields of the step Save: what a day with nothing logged is (one question, right under the preview), category, icon and Important. Under "Colour, first day and more": colour, which way is good, average or total, first day, short name, description and what it comes after. The first day is today unless the user picks an earlier one. A metric made from a category's menu starts in that category, also when a template says another.

| Answer | Type in the model | Details it asks | Starts as |
|---|---|---|---|
| Yes / no | `bool` | Its two words | Done, Not done |
| Amount | `number` | Unit; decimals (0 to 3); typed, with the step of its − and +, or with a +1 button and what each +1 adds; limits | No unit, whole numbers, typed, a step of 1, from 0 up |
| Rating | `scale` | Lowest, highest, step; a word at each end (optional) | 0 to 10 in steps of 0.25 |
| Levels | `level` | 2 to 10 names in order, each with an optional description and colour | None, Low, Moderate, High |

## Goals

A goal is always optional, and can be added, changed or removed at any time. There are seven kinds, and the answer decides which ones are offered. They are what is stored and judged; on screen they are five cards and a sentence ("On screen", below).

| Goal | Example | Yes / no | Amount | Rating | Levels |
|---|---|---|---|---|---|
| Reach | At least 2 L a day | | yes | yes | |
| Stay under | At most 2 h a day | | yes | yes | yes (at most "Low") |
| Stay between | 7 to 9 h a day | | yes | yes | |
| Total | At least 20 km a week | | yes | | |
| Average | Under 3 h on average this month | | yes | yes | |
| Number of days | Gym 3 days a week | yes | yes | yes | yes |
| None at all | No smoking | yes | yes | | yes |

- **Which days:** every day, set weekdays, X days a week or month, or every N days. Totals and averages are per week, month or year.
- **At least or at most** works for days too: alcohol on at most 1 day a week.
- **Number of days** counts the days that meet a daily condition: a yes; "at least 7.5 h"; "above None". So "at least 7.5 h on 5 days a week" is one goal.
- **Every N days:** the next one is due N days after the last yes. Doing it earlier is fine; doing it later is late.
- **Which way is good:** higher, lower or neither. A goal or a template fills it in; without either it is "neither".

### On screen: five cards and a sentence

Since 27 December 2026. The cards say what the user wants, and one sentence says how. No goal is lost, and what is stored doesn't change.

| Kind | Card | How it is counted |
|---|---|---|
| Reach | Get to | Each day |
| Stay under | Stay under | Each day |
| Stay between | Stay between | No way of counting to choose; its which days stay |
| Total, at least or at most | Get to, or Stay under | In total |
| Average, at least or at most | Get to, or Stay under | On average |
| Number of days, at least or at most | Get to, or Stay under | By days |
| None at all | None | Its "strict" switch |
| No goal | No goal, just observe | |

- **Only what the answer allows is drawn.** An amount has the five cards. A rating has no "None", and levels and a yes or no have no "Stay between".
- **"How it is counted" is a row of buttons, always in view:** Each day · In total · On average · By days. A rating has no "In total". Levels have Each day and By days for "Stay under", and only By days for "Get to". With a single one the row isn't drawn. A yes or no is always by days.
- **Each day:** "At least 20 min a day", then which days: every day, set weekdays, or every N days.
- **In total:** "At least 100 min a week", month or year. **On average:** "At least 20 min a day, each week", month or year.
- **By days:** "At least 4 days a week" or month, then "A day counts with 20 min or more", or "or less". So "at most 2 days a week with 1 drink or more" is one of them.
- **A yes or no:** "Get to" is some days a week or month, every day, set weekdays, or every N days. "Stay under" is at most N days a week or month.
- **The card gives "at least" or "at most":** the sentence says it, and has no list for it.
- **Changing the card or the way of counting** keeps a number only where it means the same thing, a day's amount. Going back finds what was typed, the ideal too.
- **A goal no screen can make** (between two amounts on a number of days, in total or on average) can only come from an imported file. It is said in words and kept as stored until the user picks another.

### Ideal target

An optional second number beyond the goal: the goal is realistic, the ideal is the best case. When the goal counts days, so does the ideal ("3 days a week, ideal 5"). "Stay between" and "none at all" have none. Reaching it is celebrated; missing it is never shown as a failure. Streaks and the daily score use the goal only.

### Streaks

- A streak counts the goal's own period: "2 L a day" counts days, "gym 3 days a week" counts weeks. Weeks always run Monday to Sunday (ADR 0020).
- A yes/no metric without a goal counts days with a yes, as today.
- Paused days, skipped days and days the goal doesn't ask for neither add nor break.
- A required value left blank ends the streak until it is filled in.
- The period still open (today, this week) doesn't break a streak. The period in which the metric started counts only if its goal is met.

### None at all

- A slip is a day with a yes, an amount above 0, or a level above the first.
- One slip doesn't break the streak. The second within the last 7 days does, and so does the third within the last 30. These are running days that include the day itself, not calendar weeks or months, and they count every slip, also those before the current streak.
- When a slip breaks the streak, the streak ends the day before it, and a new one starts the day after it. A slip that doesn't break the streak is a day inside it.
- With the goal's "strict" switch on, the first slip breaks it.
- The app shows two numbers: the streak, and the time since the last slip, which always restarts.
- Every slip shows in the stats. The app never says how many slips are left.
- The metric starts as required, because the day someone slips is the day they are most likely to log nothing. A line under the choice says so, and the user can change it.

## When nothing is logged

A required metric has no default: every day needs an answer. An optional one falls back to a default, stays blank or keeps its last value.

**One question, since 26 December 2026** (session 3a of the Redesign). Screen 4 had two controls, "Required" and "If nothing is logged". They are one part with a heading of its own, "What if you log nothing one day?" (es: "¿Y si un día no anotas nada?"), because the answer and the goal decide what it offers.

| Answer | Choices, in this order; the first is where a new metric starts |
|---|---|
| Yes / no | Counts as "no" · Stays blank (new; it always counted as "no") · Required |
| Amount with +1 | Counts as 0 · Required |
| Typed amount | Stays blank · Counts as 0 · Repeats the last value · Required |
| Rating | Stays blank · Required |
| Levels, where less is better or there is no better | Counts as the first level, by its name · Stays blank · Required |
| Levels, where more is better | Stays blank · Counts as the first level · Required (it started by counting as the first level) |

| Choice | On the Log | In Stats | With the goal | Days to fill in |
|---|---|---|---|---|
| Counts as … | Quiet, not logged yet | Counts, once the day is over | As that value | No |
| Stays blank | No answer | Left out | Neither adds nor breaks | No |
| Repeats the last value | Quiet, with its date | Left out | Neither adds nor breaks | No |
| Required | No answer, and it waits | Left out until answered | Undecided until answered | Yes, until answered or skipped |

- **What is stored doesn't change:** `required` and `when_blank`, on each version. No metric that exists changes by itself.
- **Why levels change:** a forgotten night shouldn't count as the worst one. "The first level" is the one with the lowest score in use that day.
- **"None at all" starts as Required,** and a line says why: "Chosen for you: with "none at all", a forgotten day shouldn't count as a success. You can change it." What the user picks by hand always stays, whatever they change after.
- **A yes / no that stays blank has both answers on the Log,** as a required one does: with one tap, a "no" couldn't be told from a blank.
- **Its count on the Log:** a metric that stays blank is one of the "2 of 4" of its category, as a required one, and keeps the category open. Only a required one is listed in the days to fill in.
- **History** has one entry in words for the choice, and its Undo brings both fields back.

- **A default counts** in stats, goals and streaks like a logged value, from the metric's first day. Today counts once it is logged or over.
- **A default is never stored.** It is worked out when a day is read, so the app always knows what the user really logged.
- **Stats say how many days weren't logged,** with a link to fill them in: "30 days · 18 not logged · Fill them in". The user may still remember.
- **Correlations leave out days with nothing logged at all.** Otherwise two metrics that both fall back to 0 would look linked, only because the app wasn't opened.
- **A kept last value is only shown,** with its date ("72 kg, from 14 Dec"). Averages and correlations use the days it was really logged.
- **Whole days** with nothing logged are listed in Missing data too, even when no metric is required. Days in a row are grouped ("1 to 14 Dec, 14 days"), and "Nothing to add" takes a day or the whole group off the list.
- **Paused days** have no defaults.

## Real examples

| Metric | Answer | Goal | If nothing is logged |
|---|---|---|---|
| Hours of sleep | Amount, h | At least 7.5 h on 5 days a week, ideal 7 days | Required |
| Happiness | Rating, 0 to 10 | None; higher is better | Required |
| Alcohol | Levels | None at all | Required |
| Weight | Amount, kg | None | Keeps the last value |
| Coffee | Amount, +1 | At most 2 a day | 0 |
| Running | Amount, km | At least 20 km in total a week | 0 |
| Social media | Amount, h | Under 1 h on average a week, ideal 30 min | Blank |
| Gym | Yes / no | 3 days a week, ideal 5 | No |
| Change the sheets | Yes / no | Every 14 days | No |

## The card that edits

Since 27 December 2026. "Edit" opens a list with everything in view, each line with what it is now: Name; Answer; Goal; A day with nothing logged; Category, icon and colour; More. A line opens that part alone, with the way back, and nothing is saved until the end.

- A line that changed shows before and after. The button counts the lines: "Save 2 changes"; with none it is off. "Discard" asks first when something changed.
- "Before saving" says what the edit will do and asks from when it applies: from today, from another day, or the past too, as far as each is offered. Beside "The past too" is what would change: "6 weeks met instead of 9".
- A mistake is said on its line, and on its field once open.
- History, Archive and Delete… are at the end.

## Changing a metric

No change ever rewrites, converts or deletes a logged value. Before saving, the editor says what will be different ("12 days are outside 0 to 5"), and every change can be undone from the metric's History.

| Change | What happens to past days |
|---|---|
| Name, description, icon, colour, category, order, priority | The new one shows everywhere |
| Goal, ideal target, strict | Past days keep the goal they had. The user can also pick a start date, or "since the start", after a preview |
| Required | Asked from today, or from a chosen day. It never creates missing days before it, and the editor says how many past days it asks for |
| What a day with nothing logged is | Past days keep the old rule |
| Average or total | Recalculated for all days; no value changes |
| Spelling of the unit, words at the ends, words for yes and no | The new words show on all days |
| Wider limits of an amount | Nothing |
| Narrower limits of an amount | Values outside stay, with a mark, and still count |
| Typed ↔ +1 button | Past days stay as logged; averages continue |
| A rating's range (0 to 5, now 0 to 10) | A new version. Old days keep their value and their range; averages and charts continue, compared by percentage |
| Type, or a unit of another size (L to ml) | A new version from today, or from a chosen day. Charts show the break, averages are separate before and after, and "days logged" counts both |
| Level renamed, reordered or added | Values stay on their level |
| Level removed | Days that used it keep it, as a retired level |

### Ratings are compared by percentage

A rating's percentage is (value − lowest) ÷ (highest − lowest). A 4 is 80% from 0 to 5, but 40% from 0 to 10. From 1 to 5 it is 75%, because 1 is the bottom.

- Averages, charts, records and correlations use the percentage, and show the result on today's range: 80% is "8 of 10". The stored value never changes.
- The chart marks the day the range changed.
- A percentage says how high, not how good: 80% stress is bad. "Which way is good" decides that.
- A past day is judged by the goal and the range it had. When the range changes, the editor proposes the same goal on the new range (4 of 5 becomes 8 of 10), and the user confirms it.

## Pause, archive, delete, erase

Every step except erasing can be undone, with all its values back.

| State | Where it shows | Its values |
|---|---|---|
| Active | Everywhere | Counted |
| Paused | In the Log, greyed; not asked for | Kept; paused days aren't missed and don't break a streak |
| Archived | Stats, Records, Timeline and exports; not in the Log | Kept and counted in history |
| Deleted | Only in Settings → Deleted, and in exports | Kept, untouched |
| Erased | Nowhere | Gone for good |

Deleting asks one question (27 December 2026; it was two, ADR 0019): it says how many days and values will go and when, offers "Archive instead" and the export, and asks for the metric's name. The erase waits 7 days and can be cancelled.

## Checks before saving

The creator, the import and later sync use the same checks. A definition that fails is never stored, and the message names the field and the reason.

- **Name:** 1 to 60 characters, not only spaces. A second active metric with the same name gets a warning, not a refusal.
- **Amount:** a unit of up to 12 characters, 0 to 3 decimals, a step and a +1 step above 0, the lower limit below the
  upper one. In the creator and the editor only, so that nothing already saved becomes invalid: the step (or what each
  +1 adds) has at most 3 decimals, and no more than the decimals allow.
- **Rating:** lowest below highest, a step above 0 that fits the range.
- **Levels:** 2 to 10, with different names.
- **Goal:** a kind the answer allows; inside the rating's range; "between" goes from low to high; no more days than the period has; at least one weekday; every 2 to 365 days.
- **Ideal target:** beyond the goal, in the goal's direction.
- **Limit:** 200 active metrics.

## Schema changes for step 5.2

They change ADR 0013, so ADR 0015 records them. The names are proposals.

| Table | Change |
|---|---|
| `metric_goals` | `direction` also takes `between` and `none` (none at all) |
| `metric_goals` | `target`, `target_high` (for "between") and `ideal` replace `floor` and `target`. A row with no target and another direction than `none` ends the goal |
| `metric_goals` | `measure`: `day`, `total` or `average` |
| `metric_goals` | `days_count` with `days_limit` (at least, at most), `weekdays` and `every_days` replace `frequency` |
| `metric_goals` | `strict` (0 or 1), for "none at all" |
| `metric_versions` | `threshold` goes: what a day must reach is the goal's target |
| `metric_versions` | `stat` goes; `metrics.summary` (`total` or `average`) takes its place for amounts. Ratings always average; yes/no and levels count days |
| `metric_versions` | `min_label` and `max_label`: the words at a rating's ends |
| `metric_versions` | `when_blank`: `default`, `blank` or `last`, next to `empty_value` |
| `metrics` | `kind` goes: quitting is a goal |
| `metrics` | `better`: `higher`, `lower` or `neither` |
| `categories`, `lists`, `tags`, `metric_levels` | `color` |

A new row in `metric_versions` doesn't always split the averages: only a new type or a unit of another size does.

## Left for later steps

| What | When |
|---|---|
| Icon, colour and priority in the creator; new categories and lists | 5.8 to 5.10 |
| Pausing, whole days in Missing data, and "not logged" in Stats | 5.11 |
| Templates on screen 1. Until then it offers "Create" and the metrics that already exist | 5.13 |
| The live counter, milestones, relapse events, money saved, and gradual goals planned ahead | Phase 6 |
| The final look, and the shared set of colours | Redesign, before Phase 7 |
| Whether the ideal target gives extra experience | Phase 8 |
| Merging duplicate metrics | Phase 10 |
| Reminders | Phase 11 |
| Clock times ("in bed before 23:30"), goals against your own past, automatic unit conversion | Future ideas |

## Clarifications

Agreed in the plan round and the review of step 5.1 (22 Dec 2026), and accepted with this file. The design above stays
word for word. Where it is open, this section says how it is built; where an answer here changes it, this section
wins.

### How the design is read

Numbered as in the plan round.

1. **Today.** A default counts once the day is over; a value logged today counts at once.
2. **An optional metric left blank** (a rating, a typed amount, a yes or no that stays blank) neither adds to a streak nor breaks it. A required one
   ends it until it is answered.
3. **A week, month or year is judged by the goal in force on its last day,** or on today for the period still open. A
   change "from today" counts for this week; finished weeks keep their goal.
4. **A period with an unanswered required day:**
   - an "at least" total or number of days that is already reached is met, because the missing day can only add to
     it;
   - an "at most" total or number of days that is already over is missed;
   - every other case ("at most" not yet over, "between", averages) is undecided, because the missing day can change
     the result. It ends the streak until the day is answered or skipped.
   - The design's "A required value left blank ends the streak until it is filled in" therefore holds for every period
     still undecided and for every daily goal, not for a period already met or missed.
   - Tested with "at most 1 day a week", required, and one day unanswered.
5. **Every N days.** The next one is due N days after the last yes. Paused and skipped days don't count toward the N
   days. The streak counts the times done on time; a yes after the due day is late and ends it.
6. **"None at all" is always every day:** no set weekdays, X days or every N days with it.
7. **"X days a month"** is at most 31; a shorter month then needs all its days.
8. **Goals stay inside an amount's limits** too, not only inside a rating's range.
9. **The Log draws each day with the version in force on it.**
   - A value logged under another version gets a mark only when that version has another type or another unit, or a
     rating range of its own.
   - A change of typed or +1, of required, or of what shows when nothing is logged never causes a mark.
   - Changing a marked value stores it under the version in force.
10. **"Nothing logged at all"** (for correlations) means no value and no +1 tap of any metric that day. Skips and events
    don't count as logging.
11. **A metric whose versions split** (a new type, or a unit of another size) is correlated only on the days of its
    latest comparable versions.
12. **Charts mark the day a measurement changed** from step 5.2d. In 5.2d the demo gains a rating whose range goes from
    0–5 to 0–10 halfway through, and a goal that changes, so that percentages and goal history can be seen and tested.
13. **The design above stays word for word,** followed by this section. ADR 0015 records where the columns differ from
    the names proposed above.
14. **The demo grows from 18 to 23 metrics,** so each speed table says how many metrics and rows it ran on.

### Answers from the plan round and the review

**Required**

- `required` belongs to a version (`metric_versions.required`, next to `when_blank`), so a change "from a day" leaves
  earlier days with their own rule. `metrics.required_from` goes.
- Turning `required` on or off "from a day" sets it on the version that starts that day and on every later one.
- A new metric is required from its first day; the preview says how many past days that asks for.
- **The "Required from" setting goes.** Each version's `required` is the only rule: a date that hides days could also
  hide the days the user chose to be asked about. It goes from Missing data in 5.2c, and from Records' "full days" in
  5.2d.

**Where the data starts**

- **The "Start date" setting goes too.** Without it, Records had no start and showed nothing; with it, the Log refused
  earlier days.
- The start is derived in the store: the earliest first day of any metric, or the earliest logged day if that is
  earlier.
- The Log has no lower limit: any past day can be logged.
- The Log changes in 5.2c, the other views in 5.2d. The views are tested on a database without the setting.

**Changes that start a new version, and changes that don't**

- **From a day, as a new version:**
  - type, and typed or +1;
  - a unit of another size;
  - a rating's lowest and highest;
  - required, and what shows when nothing is logged (`when_blank`, `empty_value`).
- **On the versions that measure the same way, with no new version:**
  - the unit's spelling, and the words (yes and no, a rating's ends);
  - decimals, the step, and the +1 step;
  - an amount's limits;
  - the time format.
- **"Measure the same way"** means the same type and the same unit.
  - Such an edit reaches the current version and the earlier ones with the same type and unit. With v1 in L and v2 in
    ml, correcting "ml" to "millilitres", or changing the limits, leaves v1 as it is.
  - When the unit's text changes, the editor asks: is it the same unit written differently, or a unit of another
    size?
  - Averages split only at a new type or a unit of another size.
  - Tested with two versions in different units.
- Every edit is still one transaction and one entry in the metric's History.

**A goal belongs to its measurement**

- When the type or the unit's size changes, the old goal ends on that day, unless the user sets a new one in the same
  edit; the editor asks.
- For a rating's range, the editor proposes the converted goal, as the design says.
- `checkModel` reports a live goal that doesn't fit the version in force.
- A week, month or year in which the type or the unit changed is judged only on the days of the new measurement. Like
  a metric's first period, it counts only if it is met.
- The judging and the checks come in 5.2, the editor in 5.4.

**A goal whose unit changed** (agreed after step 5.3)

- A goal's unit is what its results count: days, weeks, months or years, or the times of "every N days", where each
  N is a unit of its own. "None at all" counts its slips its own way.
- Counts and streaks use only the results since the unit last changed, up to the goal in force at the range's end
  (today, for a range that hasn't ended).
  - With "at least 1 a day" from 1 Oct and "at least 20 a week" from 1 Dec, the card on 22 Dec counts the weeks from
    the week of 30 Nov, never the 61 days before. A range that ends on 30 Nov counts those days.
  - A change of target alone ("20 a week", then "25 a week") changes nothing. A stretch without a goal doesn't change
    the unit either.
  - The streak starts again when the unit changes.
- No stored row changes: each period keeps the goal it was judged by.
- This holds wherever results are counted or streaks shown: the Stats cards, Months at a glance, the Timeline's
  month numbers, Records and the Log's week line. Records count with the goal at the end of the range, so a past
  year counts in that year's unit.
- Since ADR 0022, a card or a month of a calendar month or longer is judged by its total, in that same unit, and says
  its periods after it.

**A chart's periods, as the goal judged them** (agreed after step 5.3)

- When a bucket is the goal's own period (a week of a goal judged by the week, a day of a daily one), its colour,
  its status words and its place in "N of M at the goal or better" come from the goal's judgement, finished or not:
  - met, or met with the ideal: its colour, counted as a hit;
  - missed: grey, as on the Log, counted;
  - undecided (a required day left unanswered): no goal colour, counted in M but not as a hit, as the card does; the
    tooltip says why;
  - open, or nothing to judge (such as a first week that wasn't met): no goal colour, not counted.
- This doesn't depend on a goal line. So the chart grouped by the goal's period gives the same two numbers as the
  card: "15 of 22 weeks at the goal or better" next to "goal met in 15 of 22 weeks".
- Any other bucket is compared with its goal line, only a reference, and while it still runs it has no goal colour
  and isn't counted.
- A goal that counts days ("7.5 h or more on 5 days a week"), on an amount or a rating, has no line on the week and
  month charts: their point is an average, and the goal isn't about it. Its own periods say "4 of 5 days at 7.5 h or
  more" in the tooltip. The day chart keeps the daily line.
- A yes/no is never charted day by day, so a yes/no goal judged by the day has no chart grouped by its period.

**The first day**

- `metrics.tracked_from` goes: a metric's first day is its first version's `valid_from`.
- A value logged on an earlier day is stored under the first version and counts alone. It never moves the first day,
  and no default fills the days between. Only the user moves the first day, in the editor.

**Weekdays**

- `metric_goals.weekdays` is a bitmask: Monday 1, Tuesday 2, … Sunday 64.
  `checkModel` accepts 1 to 127.

**Levels, by their score**

- A level goal ("at most Low") is read by the level's `score`, and the scores of a metric's live levels are all
  different (`checkModel`).
- **The "none" level** is the level with the lowest score among those in use on that day: added on or before it
  (`from_day`), and not retired by then (`retired_from`). It is not the first on screen, and not the lowest level
  today.
  - It is the default of an optional levels metric, and a slip is a level above it.
  - So retiring "None" doesn't turn old "Low" days into non-slips. Only a re-ranking the user confirms changes past
    days.
  - Tested: retire "None", add a lower level later, and past defaults and slips stay the same.
- A logged level is read through its `level_id`, never through a stored number: its row's `value` is empty.
- In 5.4, reordering levels also renumbers their scores, as long as nothing is logged. After that, the editor asks
  whether only the order on screen changes, or the ranking too, for all days, with a preview.

**Clearing a value**

- Clearing a value is a soft delete (`deleted_at`), so that it syncs.
- A live value row always holds a number or a level. A day left blank on purpose is a skip.

**Yes/no goals**

- A yes/no goal stores `target` = 1 (a yes), so the rule "a row with no target ends the goal" doesn't end it.
- It can be on every day, on set weekdays, on X days a week or month, or every N days.
- **A "none at all" row never stores a target,** for any answer, yes/no included. `checkModel`: with direction 'none',
  `target`, `target_high` and `ideal` are empty.

**Two columns that go**

- `plain_count` and `counts_as_done` go, with `stat` and `threshold`. "Which way is good" takes their place: a yes/no
  or levels metric where lower is better shows "days without" in Records, and is left out of the Log's "done" count.

**Saving a day**

- `saveValues(day, answers)` writes only the metrics the user touched:
  - no default is ever sent;
  - a value that isn't touched keeps its own version;
  - a new or changed value is stored under the version in force on its day.
- A +1 metric changes only through its taps or a hand correction, so a save never takes taps back.

**Two changes on the same day**

- There is only one live version per metric and starting day, but values may already be logged under the version
  being replaced.
- The replaced version is soft-deleted and stays readable:
  - the values logged under it still point to it;
  - the app loads deleted versions to read them.

  The same goes for goals.
- `checkModel` counts only live rows for "one per day", and lets a value point to a deleted version.
- Tested end to end in 5.4: create a metric, log a value, change its type on the same day.

**A day's total, typed and +1**

- A day's total is its live typed value plus its live taps, whichever version is in force. Values of another type or
  unit are never added.
- From typed to +1, on a day that already has a value: the taps add to that value.
- When a typed value replaces a day's taps, `saveValues` soft-deletes those taps in the same transaction. Otherwise 3
  taps, then typing 5, then going back to +1 would show 8.
- Tested with that sequence: 3 taps, a typed 5, then +1 again shows 5.

**The yes/no control**

- Two buttons, with the metric's own two words, or "Done" and "Not done".
- An unanswered day has neither pressed. The default is shown as a hint, and pressing it stores it as a real answer.
- For yes/no and levels, pressing the chosen answer again takes it back.

**How step 5.2 is built**

- Four PRs:
  - 5.2a: the schema and the demo;
  - 5.2b: what a metric says on a day, goals, streaks and slips;
  - 5.2c: the Repository, the store and the Log;
  - 5.2d: Stats, Records, Correlations and the Timeline.
- Between 5.2c and 5.2d only, those four views read through a bridge marked as temporary in the code. 5.2d deletes it.
- After a save, the store rebuilds the readings of the metrics that changed, never all of them.

**Speed**

- Measured at three points:
  - before the first change;
  - right after 5.2a, with 23 metrics;
  - at the end of session 1.
- The 20% rule compares the last two.
- The CPU check of `docs/dev-setup.md` runs before and after each run. If runs 2 and 3 differ in it by more than 25%,
  the run is repeated: the 450 ms limit alone would miss that.

### Answers from the plan round of session 2 (steps 5.4 to 5.7)

Agreed on 22 Dec 2026. Where they differ from what is above, they win.

**Required**

- On screen 4 a new metric doesn't start as required. It turns on by itself when the goal "none at all" is
  picked, and stays changeable. Since session 3a of the Redesign it is one of the choices of "When nothing is logged".
- When it is on, it applies from the metric's first day, and the preview says how many past days that asks for.
- When editing, picking "none at all" turns it on too, visibly, from the goal's day and never earlier.

**Undo**

- Each History entry has its own Undo, field by field:
  - each column the change wrote goes back, if it still holds what the change wrote;
  - a column a later change wrote again stays as that change left it, and the undo's preview names it;
  - the result goes through the validator. If it doesn't fit, nothing is written, and the message names the later
    change to undo first.
- Example: Energy goes from 0–5 to 0–10 (its goal 3 becomes 6), then the goal goes from 6 to 8. Undoing the range
  is refused: the goal 8 would be outside 0 to 5.
- An undo is an entry of its own, and undoing it puts the change back. "Created" has no Undo: removing a metric is
  Delete.
- ADR 0016 says what an entry holds.

**A new type or unit dated before days already logged**

- It is allowed, with the warning: the values logged in the old measurement keep it, show with a mark, and count in
  neither run.
- No change can be dated in the future, so the editor offers "Start today instead".
- If today already has a value under the old measurement, the editor says it won't count until today is answered
  again.

**Re-ranking levels**

- Goals follow the level. Every goal column that holds a level's score (`target`, `target_high`, and `ideal` when it
  isn't a number of days) moves with it, on live and soft-deleted goal rows.
- Undoing the re-ranking puts them back.
- With nothing logged, putting levels in another order renumbers their scores. Once something is logged, the editor
  asks whether only the order on screen changes or the ranking too.

**From a day means from that day on**

- When later versions exist, a change dated before them reaches them too, field by field. A range changed from
  1 Dec, with another version starting on 10 Dec, doesn't go back to the old range on the 10th.
- A later version keeps a field only when a later change set that same field. The editor says so before saving.
  - So a version owns the fields its change set (ADR 0016), and takes the others from the version before it.
  - A version that starts a measurement of its own (a new type, or a unit of another size) takes only "required"
    from before.
- Goals work the same way: a goal set from a day replaces the later goal rows up to the next change of measurement,
  and the preview names them. A rating's goal is written again at each later range, converted by percentage.
- A goal the user left as it was, read on the new range (the editor's proposal of 3 of 5 as 6 of 10), is not a new
  goal: every goal row keeps its days, each converted where the range changed.
- A change dated before the current measurement began can only change "required". The rest, such as a rating's
  range dated before the rating existed, is refused, with the first day it can apply from.

**Undo follows the same rule**

- Undoing a change that added a version also takes its fields out of the later versions that only copied them.
- Tested: C1 changes the range (a new version), then C2 turns "required" on from a later day (a version that copied
  the range). Undoing C1 leaves C2's version with the old range, still required.
- The undo's preview shows the same effects, with counts, as an edit's. Values logged under a version the undo
  removes can stop counting.

**The first day**

- Moving it moves the goal that started on it, both ways.
- Moved later, the goal in force on the new first day starts on it, and the goals before it go, so none starts
  before the first day and no day loses its goal.
- It can't move past the next version.
- Levels that exist from the start keep `from_day` empty. Levels added on or before a new, later first day now exist
  from the start.

**The preview's Stats line**

- For a metric with no values, it is labelled as an example ("Example: average 12 min a day"). When editing, it uses
  the real values.
- Nothing made up is ever stored.

**The order**

- Move up and Move down write no history entry, and `MetricChange` has no "move" kind: moving back is the undo.
- A change of category is in History. It puts the metric at the end of that category.

**Screen 3**

- Under the sentence, "How it will look on your Log": the ring and the line the Log gives that goal, in the user's own unit,
  on a made-up day and never on the user's (27 Dec 2026, S3b.8b; before, an example in words under each kind of goal).

**The rating control** (agreed with the plan of session 2)

- A rating's possible values are (highest − lowest) ÷ step + 1.
- Up to 7 get one button each, in the rating's own step: 1 to 5, or 0 to 3 in halves (0, 0.5, … 3).
- More get the slider, in the rating's own step: 0 to 10 in whole steps or in 0.25s. Its number keeps its place
  (24 Dec 2026, below).
- A logged value that is none of the buttons (logged on another range) shows beside them, marked.
- Since the redesign (R.4b, ADR 0021) this is only what comes already picked, and a rating with more than 41 values
  starts as a number. Its maker can choose a bar, a number or buttons.

**Undo instead of asking**

- 5.6: after Archive or Delete from a card, a message with "Undo", instead of asking first.
- 5.7 (the button goes in session 3a of the Redesign: lowering the total takes back the newest taps, by the same rule):
  after a hand correction, "Undo +1" covers only the taps made after it. It deletes the newest live +1 row
  created after the day's newest hand correction, and isn't offered when there is none.

**How it is built**

- One planner for both repositories, as for a day's values: `repository/edit.ts` and `repository/undo.ts`. The
  editor runs the same planner to check a draft before saving.
- An edit that changes nothing writes nothing, not even a History entry.
- Icon, colour and priority are columns the planner already writes; the editor offers them from 5.8 and 5.10.
- In 5.4 a goal changes from the edit's day. A chosen day, or "since the start", comes in 5.5.
- The demo writes its metrics and its two halfway changes through the planner, so its History isn't empty. Its
  Energy goes in whole steps on both ranges, since a step is the same on every version that measures the same way.

**What the editor says and shows** (after the review of 5.4)

- A goal fills in "which way is good" only while it says "neither", or while a goal of this session filled it in.
  It never changes a way the user chose or that the metric already had.
- A goal that says the other way than the one the user chose gets a question on screen 3: change "which way is good", or
  keep it. The card says "at least" or "at most" (S3b.8a). In a number of days, what makes a day count starts as the good
  days for "Get to" and the bad ones for "Stay under".
- A goal fills in "total or average" only for a new metric whose user hasn't chosen it. Otherwise a total or average
  goal that says the other summary gets a question on screen 3.
- When the card, the way of counting or the period changes what a number means, the box starts empty, and going back finds
  what was typed (27 Dec 2026, S3b.8a; before, it was cleared). Each day, an average, a day that counts and "Stay between"
  count a value a day; a total counts the whole period; a number of days counts its ideal in days of the period. An ideal
  also goes with its card.
- "What changes", right under the preview, lists every field that will differ, before → after, then the sentences.
- Screen 2 has a still drawing for each answer. The picked one's details open in one card under the four, and under it is
  the Log's own row, to try (27 Dec 2026, S3b.7; before, each answer had its control to try from the start).
- An average goal reads as an amount a day: "at most 4 h a day on average, each week"; a rating's as "6 or more on
  average, each week".
- On a metric's first day, before the day is decided, its Log line says "Starts today" with its goal. A week with no
  day decided yet says so, rather than "0 of 0 days".
- Undoing a type or unit change says that the measurement from before runs on, the break goes, and how many days
  count again and how many stop counting.
- History marks each entry as the last undo in a chain left it: undo, undo that undo, undo it again, to any length.

**Goal history** (step 5.5)

- A changed goal applies from the edit's day (today, or a day picked), or "since the start". Since the start means
  since the first day measured as it is now: the first day, unless the type or the unit's size changed since, as a
  goal can't judge days measured another way. Its goal replaces every goal row of that stretch, a rating's written
  again on each range; the History entry is dated from that day when nothing else in the edit is dated.
- "Before saving", on the card, judges the past again, the goal as it is and as it would be, over the same logged days:
  the streak now, the best streak, the periods met and the Records rows that change. It shows only when a number
  changes, so a goal from today, which judges no past day differently, shows none.
- Levels ranked again for all days get the same preview, as the goals follow their level and the days score anew.
- When the goal in force counts in another unit (days instead of weeks), the preview says its streak starts again.

**Archive, delete, restore** (step 5.6a)

- Archive and Delete, in each Log card's menu, happen at once. A message at the bottom of the page says what
  happened, with Undo, and takes the focus, as the card is gone; it goes on its own after 12 seconds unless the
  pointer or the focus is on it. Undo is the opposite action (unarchive, restore), not History's Undo: archiving,
  deleting and bringing back are each an entry in History, which offers no Undo on them, and the repository refuses
  one.
- Settings → Metrics and categories lists the metrics in use, Settings → Archived the archived ones (Use again, History,
  Delete) and Settings → Deleted the deleted ones (Restore). A deleted metric that was archived comes back archived.
- Screen 1 offers Restore for an archived or deleted metric with that name: it comes back into use, restored and
  unarchived, and its editor opens.
- "Delete this day" on the Log removes only the values of the metrics the Log shows; an archived or deleted metric's
  value that day stays, so restoring brings every value back. The button shows only when the Log shows a value.
- A metric deleted while the page is open stops being charted, compared or explained in a pair, and the address stops
  naming it; an address that names a deleted metric is read as if it named none.
- The days CSV lists the archived metrics among the others, then a column per deleted one, "Name (deleted)".

**Erase** (step 5.6b)

- Erase is offered only for a deleted metric, in Settings → Deleted. It opens a question under the
  row: what goes ("137 days: 324 +1 taps", a count left out when it is 0), the 7-day wait, the export of everything
  (the same JSON as Settings → Export a copy), and the name to type. "Erase in 7 days" is enabled once the name matches as
  written, spaces around it aside; the repository checks the same and refuses otherwise.
- While it waits, the row says "Erased on <day>, unless you cancel it" with "Cancel the erase"; Restore also cancels
  it, in the same transaction. Asking again while one waits changes nothing.
- The erase is carried out as the database opens (`openLocal`), in one transaction, once 7 days have passed since the
  request. It removes every row that names the metric, read from the model's links, so a later table can't be
  forgotten; events that mention it keep their text and lose the link; the request stays, marked done. If the metric
  was brought back meanwhile, the request is cancelled instead.
- Asking for an erase and cancelling one write no History entry: the `erase_requests` row is their record, and the
  History goes with the metric.

**Several +1 taps a day** (step 5.7; in session 3a of the Redesign the box and Undo +1 became the total of one pill, saved
with "Done": see "+1 is one pill with two numbers" in [`design/log.md`](design/log.md))

- A +1 card shows the day's total in a box and a "+1" button in its own step, in place of − and +. Each tap is one
  `plus_one` row of that step, under the version in force that day (`tap`), so taps add up and none overwrites
  another. A tap that would take the total over the metric's highest value is refused, and at that value the button is
  off (still focusable, so a quick run of taps keeps the focus).
- The box is the hand correction: a total typed there is saved, once the typing stops, as one `manual` row for the
  difference, as before. Undo +1 (`undoTap`) soft-deletes the day's newest live `plus_one` row made after its newest
  live `manual` row; it shows while there is one (`LoggedTap.plusOnes` counts them), so a correction ends what Undo +1
  can take back. With none, `undoTap` writes nothing and answers with the day as stored. When the last one goes, the
  focus moves to +1. *Since step S3a.4 `undoTap` is gone:* a total stored with "Done" soft-deletes the newest taps since
  the last `manual` row when their amounts are exactly what goes (`newestTaps` in `repository/save.ts`), and is a
  `manual` row otherwise. "Clear" takes back the whole day of the metric (`clearValue`), and its Undo brings back those
  same rows (`undoClear`).
- On the Log, a +1 metric never enters the draft: its taps, its Undo +1 and its typed totals go on one queue, written
  in the order they were made, one at a time and never beside a save of the other values, and each answer goes into
  the store before the next write starts. So 20 quick taps are 20, even with another value saved in the middle. Taps
  still being written show beside the total ("+2…", in the metric's unit), never added into it; a write that fails
  stays, with the ones after it, and the status line offers Retry, as for a failed save.
- The creator's preview has no queue: its +1 adds to the box, and nothing is stored.

### Answers from the plan round of session 3 (steps 5.8 to 5.13)

Agreed on 23 Dec 2026. Where they differ from what is above, they win. Each step adds below what it decided while it
was built.

**Recorded as decided**

- Deleting asks for the erase, and asks first when anything was logged (ADR 0019, step 5.9b; one question with the name
  typed since session 3b of the Redesign, ADR 0025). This replaces 5.6a's "Delete happens at once, with
  Undo", 5.6b's separate Erase, and "Erasing is only possible from Deleted metrics".
- A template's name, description and levels follow the app's language until the user changes them (ADR 0018, step
  5.13a). This replaces "translated once" from #123.
- Stats' line is "Days with nothing logged: 3 of 30" for the range, with Clarification 10's meaning, and says how it
  differs from Missing data: "Days with nothing logged: 3 of 30 · 1 skipped or paused".
- One schema version 3, in step 5.9a (ADR 0018). "Start my own" and "Open the demo" work on the database driver, below
  the `Repository` interface, as the import does. Every metric can be skipped, not only required ones.
- The colours and icons are a provisional set, built without stopping. A preview page of both comes at the first stop.

**Icons and colours** (steps 5.8a and 5.8b)

- About 60 line icons copied from Lucide (ADR 0017). Emojis are not offered as a metric's icon.
- The colours are for icons, edges and chart lines, never for text. Each needs 3:1 against `--bg`, `--surface` and
  `--raised` in every look (WCAG AA for graphics); a place that uses one as text needs 4.5:1. Softer colours are
  preferred, with one shade per mode where that passes: the Redesign will keep one light and one dark look.
- Built (5.8b): 8 colours (blue, orange, green, violet, pink, teal, red, gold), stored by name, one shade per mode,
  the same in every style and palette. Light mode has the lightest shade that passes 3:1 in every light look; dark
  mode has a soft one, about 5.4:1 or more. A category's colour by its place is one of the first five; "Other" is grey
  until it has a colour of its own. A metric's colour is its own, else its category's; the creator's first choice is
  "The category's colour". The colour is the card's top edge, the icon, the chart's series and the row's left edge in
  Settings; the one text on a colour is Stats' weekday heat map, whose numbers keep 4.5:1 on its strongest tint.
- History says a colour by its name in the page's language ("Teal"), and no colour as "The category's colour".
- The validator checks only the format of an icon's or a colour's name. A name it doesn't know (one from a later
  version) shows no icon, or the category's colour, and is never refused.
- A level's name may be or hold an emoji. A level whose name has no letter or digit ("😀") needs its description,
  which a screen reader reads (`issue.levelHint`). Such a level's button is named by its name and description; other
  names are said alone, with the description as the tooltip, so a button's name stays short. History says a wordless
  level with its description too: «😀» («Happy»).
- History names an icon by its name in the page's language ("Moon"); one from a later version, as it is stored.
- The icon field on screen 4 shows eight (27 Dec 2026, S3b.9a): the chosen one, those the metric's name says, then the
  list's own order. Its arrow opens all of them: "No icon", then the icons as native radio buttons in a grid, so Tab
  reaches the group once and the arrow keys move between icons. A search box finds them by a word in English or Spanish, whatever the
  page speaks, ignoring case and accents; Enter in it does nothing. The chosen icon stays in the grid while a search
  hides it.

**Categories, delete and archive** (step 5.9)

- "Other" is a row: it can be renamed, recoloured and moved, never deleted or archived. Metrics with no category, or an
  unknown one, still land in it. There is exactly one live "Other" per profile (`user_id`), as ADR 0013 lets two
  profiles meet in one account later.
- A metric with nothing ever logged (no value and no tap, deleted rows included) is deleted at once, with Undo in a
  message, like an empty category. So is a category whose metrics all have nothing logged. They still wait their 7
  days in Deleted. Everything else gets the question, with the name typed, and the repository refuses a delete without the typed name
  when something was logged.
- "Archive instead" doesn't show for something already archived. The counts say what they count: "5 metrics, 640
  values on 134 days".
- The typed name is the name shown. For a template's name that follows the language, either language is accepted.
- A metric archived with its category, unarchived alone, brings the category back with only that metric; the others
  stay archived, each on its own.
- In Deleted, each metric under a deleted category has its own Restore. It comes back in "Other", and the rest still
  goes.
- With a list open, "Delete this day" and "Skip this day" still mean the whole day. Their words say so, and the
  delete's confirmation says how many of the values are not on screen.
- Dragging near the top or the bottom scrolls the page, and Esc puts the row back where it was.
- Built (5.9a): a metric in "Other" keeps no category (`category_id` null); the "Other" row holds only its name,
  colour and place, and every new database gets it. With no name of the user's, it is called "Other" in the page's
  language. Two live categories can't share a name, capitals and spaces at the ends aside. A new category goes at the
  end, before "Other" when "Other" is last, and starts with a colour no category shows yet (or "By its place").
  Deleting an empty category is done at once with Undo, and it waits 7 days in Deleted like a metric; Undo restores it
  where it was. Category changes are not History; a metric's change of category stays one. "New category…" on screen
  4 makes the category in the same transaction as the metric, so closing the creator leaves none behind. The demo's
  categories have their colours stored, so moving one doesn't change its colour.
- Built (5.9b): every delete writes `deleted_at` and an erase request per metric, and one for a category, in one
  transaction; Restore cancels them in the same way. A category takes every live metric in it, archived ones too,
  each marked `deleted_with`; restored, the category comes back as it was (archived if it was) with exactly those. A
  metric restored on its own goes into "Other", or into its category if that is live again; restoring or unarchiving
  one into an archived category brings the category back with only that metric. Each metric's entry in History says
  "with its category Mood" when the category took it, and names a deleted category by its name. Archiving a category
  asks nothing: nothing is lost. An archived category leaves the main list in Settings, the moves and screen 4's
  category choice (but the metric's own), and no metric is moved into an archived or a deleted one. The first
  question counts values and +1 taps apart ("640 values and 12 +1 taps on 134 days"), and lists and chains once they
  exist. Undo after a Restore deletes it again, as the typed name had allowed. The message after a delete gives the
  erase day: "Deleted Energy: erased for good on 30 Dec, unless you restore it in Settings → Metrics."
- Built (5.9c): with a list open, the Log keeps its categories in their order and shows in each only the list's
  metrics, in the list's order; a category with none of them is left out, and the jump bar with it. "Still to
  answer" is a required card with nothing logged that day and no skip (changed after Stop 1: optional ones made the
  line show every day); with no required one hidden, there is no line. The chosen list is the device setting
  `logList` ('all' or a live list's id, checked by the repository); one stored for a list deleted since reads as
  "All", and comes back with the list's Undo. A list's name follows the rules of a category's (needed, unique among
  live lists, capitals and spaces aside). `createList` takes the name and the metrics together, so a new list is one
  transaction. A deleted metric keeps its place in its lists: after an edit of the list it is still after the same metric
  (S3b.11b), Restore brings it back there, and its erase removes it. "Skip this day" (step 5.11b) follows the same rule as "Delete the whole day".
- Built (5.9d): in Settings → Metrics each metric and each category has a handle. A drag starts once the pointer
  has moved 6 px, so a tap is nothing, and works the same by mouse and by touch (Pointer Events; the handle is in
  `touch-action: none`, so a finger on it drags instead of scrolling; no library). The handle is hidden from screen
  readers: Move up and Move down, in each row's "⋯", are how the keyboard does it (S3b.11b). A metric dropped in its own
  category only moves, with no History, as they do; dropped in another, it goes there at the drop's place, as one History entry (its change of category, as
  on screen 4). Dropped on a category's head it goes first; on an empty category, into it. A drop that changes
  nothing writes nothing. Esc, leaving the window or a touch taken over puts the row back. The lists are
  dragged too since S3b.11b, and so are the metrics in one.
- Built (5.10): "Important", in the step Save and under "More" of the card, writes `priority` 'high' when on and 'normal' when off; a 'low' one (nothing
  writes it yet) stays 'low' until the switch is turned on. On the Log the important metrics come first in each
  category, each part in the user's order; with a list open, in the list's order. Missing data lists them first in
  each day, and hides nothing. The mark is "Important" with a pin (a star until step R.3a): the pin hidden from screen readers, the word read, never
  inside the user's text. The sentence counts the other important metrics still in use (archived ones aside, the
  one being edited too) and shows from five of them, next to the switch and in its description; it never blocks.
  History says "Important: no → yes". Stats, Records and the Timeline keep the categories' order.

- Built (5.14a): each metric in use has Archive and Delete in Settings, since S3b.11b in the "⋯" of its row, the same menu as
  on the Log, and the card that edits a metric in use ends with History, Archive and
  "Delete…" (S3b.9b); with changes not saved, it asks first whether to go on without them, and No keeps the editor
  and the changes. All of them, and the card's menu, ask the same questions.

**Pause, skip and chains** (steps 5.11 and 5.12)

- A value logged on a paused day stays as logged and counts in averages, totals, charts and Records' averages. Goals,
  streaks, "none at all" and "every N days" treat the day as paused: it neither adds nor breaks, and a period with it
  counts only if met. Missing data never asks for it. Logging on a paused day only counts that day; the pause ends only
  with Resume or on its end day. Pausing past days never touches a value.
- One exception: for a "none at all" goal, a slip logged on a paused day still counts as a slip, by the usual rule,
  because the app must never say "40 days without" when one was logged. A paused day without a slip neither adds nor
  breaks. "Pause…" says this for such a metric.
- "Pause everything" pauses every active metric at that moment; those already paused then are left as they are, and
  the message says how many. The message's Undo after Pause takes the pause back; after Resume it puts the end back.
  Pause and Resume are each a History entry, with no Undo in History (as Archive).
- Built (5.11a): a pause starts today or on a past day and ends on a chosen day (it may be a later one) or when
  resumed; one that would start after today, end before it starts, or pause an archived metric is refused. A value
  logged on a paused day counts toward its week, month or year, which then counts only if met; a daily goal, a
  yes/no's days in a row, "every N days" (a time done on a paused day neither resets the clock nor counts toward the
  due day) and Records' runs of days leave the day out. A metric already paused on any of the days asked for is left
  as it is: for one metric the message says nothing changed, for a category or everything it says how many. Resume
  makes yesterday the last paused day, or takes a pause begun today back whole. The message's Undo puts the pause
  rows back as they were, unless a pause made since covers the same days. History titles them "Paused" and
  "Resumed", with the pause's days before and after ("Pause: no pause → 8 Dec to 20 Dec"), and offers no Undo. On the
  Log a paused card takes the muted colour and a dashed edge (its words keep their contrast), says "Paused until 5
  Jan" or "Paused", and has Resume while the pause covers today; its menu has "Pause…" or "Resume"; each category's
  head has "Pause…" (or "Resume" once all of its metrics in use are paused today); under the cards and in Settings →
  Metrics, "Pause everything…" or "Resume everything". A paused card counts in its category's "x / y done" only
  once answered, and a list never counts it as still to answer. checkModel: a pause ends on or after its first day.
- A logged value always wins over a skip, whole-day skips included, as `readDay` does today.
- Built (5.11b): a whole day skipped is one `day_marks` row with no metric (its id derived from the profile and the
  day), so skipping it twice is still one mark; `skipDays` refuses a day to come. Skip is open to every metric in use
  that day (a version in force, not archived), required or not. On the Log, "Skip this day" (or "Skip the whole day"
  with a list open) and "Ask for this day again" sit in the actions under the cards; each card's menu has "Skip: not
  due, or couldn't" while nothing is logged that day and it is still asked for (not paused), or "Ask again" for its
  own skip; its title says "No or 0 means you didn't do it. Skip means it wasn't due, or you couldn't: it counts
  neither way." A skipped card says "Skipped: it wasn't due, or you couldn't" with Ask again, or "Skipped with the
  whole day", taken back only with the day; it counts in "x / y done" only once answered (a category with nothing
  to answer shows no count; #210). Each is done at once and
  said with Undo. Missing data lists "Days with nothing logged" from where the data starts to yesterday, in runs,
  newest first ("4 Dec to 6 Dec, 3 days"), leaving out a day skipped whole and one with every metric in use paused
  (one metric skipped alone still has nothing logged); "Fill in" opens the run's last day, "Nothing to add" skips
  the run whole, and each day skipped whole is listed once under Skipped with "Ask again". Stats shows, under the
  range and only when there are any, "Days with nothing logged: 3 of 30 · 1 skipped or paused" with a way to Missing
  data: of the range's days from where the data starts to yesterday, the days Missing data looks at (not today
  until it's over, nor a day before the data starts: on the first day of a new log there is no line; #210), those
  with nothing logged at all, as the correlations leave them out (`loggedAtAll`, Clarification 10), and how many of
  them Missing data doesn't ask for. A Stats card with a goal says "3 skipped" beside the goal's words when the
  range has skipped days, with no judgement.
- "Next: Journal", when the list filter hides Journal, switches to "All" first.
- Built (5.12): the cue is the draft's `after` and one `metric_chains` row per metric (its id derived from the
  metric), written by the edit planner like any field, so History shows "Comes after: none → Coffee" and its Undo
  takes it back; an edit that doesn't send `after` keeps the cue. Refused, with nothing written: the metric itself
  ("A metric can't come after itself."), a cue that isn't a live metric when it is new, and a circle through every
  other live chain row, whatever their ends' state, with the metrics on it named ("Journal already comes after
  Coffee, so Coffee can't come after Journal", or "…, through Tea, …" for a longer one). Screen 4's "Comes after",
  behind "Colour, first day and more", offers every other metric in use in the Log's order, and keeps offering the cue in force while it is
  archived or deleted, marked so. On the Log the line shows once X has a Yes (a yes/no) or any value (the rest),
  for each metric after it that is in use that day and not answered, skipped or paused; pressed, it focuses Y's
  control. Deleting or archiving either end changes no row: the chain is hidden, worked out from both metrics, and
  a restore brings it back; the delete's first question counts the chains and names each ("Gym after Sleep"). The
  erase of either end removes the row (from the model's links).

**Templates and the welcome** (step 5.13)

- A template's unit (steps, cups, cigarettes) is written once, in the app's language, and is the user's from then on:
  a unit's text decides whether two versions measure the same way, so translating it would split the averages.
- The welcome screen replaces the tabs while the database is new, and offers a language choice. Metrics added to the
  demo go with it when the user starts their own. "Start my own" makes a new profile id, and its question also offers
  the export, in case the demo was used as a real log.
- The 200-metric speed run is for `npm run perf` only; it never reaches the demo you open.
- Built (5.13a): sixteen templates in four groups (Body: Sleep, Exercise, Steps, Water, Weight; Mind: Mood, Energy,
  Stress, Meditation; Habits: Reading, Study, Time outdoors, Screen time; Cut down: Alcohol, Smoking, Coffee), each
  with an icon, no goal and not required, in `web/src/templates/`. Screen 1 shows them by group, all with nothing
  typed, and narrows them by any word typed, in either language, case and accents aside ("gym" and "gimnasio" find
  Exercise); the foot's "Create" still makes one of the user's own. A template already the user's (by its key: live,
  archived or deleted) opens or restores it instead. A template is a card, and pressing it fills every screen and opens
  screen 4. The
  metric keeps `template_key`; its name and description follow the language while `name_from_template` and
  `hint_from_template` say so, and each level while it keeps its `key`: the form follows while the box reads as the
  template's words in the page's language, and saving it so in the other language changes nothing (the row keeps the
  words of the day it was made). The page shows the template's words in its language through the store
  (`templates/names.ts` `asShown`), on every tab and in the days CSV; History names the two flags ("Name in the
  app's language: yes → no") and never the key. A group becomes the category it goes in: a live one in use with
  the group's key, else one the user named as the group in either language, else a new one with the key and no
  name of its own, which shows the group's words in the page's language until the user names it (made with the
  metric, in the same transaction). Deleting it, or a metric that follows its template, accepts the name shown in
  either language.
- Built (5.13b): an empty database is made empty and marked `origin` 'new'; the demo fills it only when the address
  asks (`?demo-days=150`, for the end-to-end and speed tests; `&demo-metrics=200` repeats the demo's metrics under
  numbered names, for `npm run perf` only). While the origin is 'new' the page shows the welcome screen in place of
  the tabs: the language, the templates by group as chips (each opens the creator filled in, on screen 4), "+ Create
  your own", "Open the demo" and "Import a copy". The first metric or event created marks the database 'user', in
  the same transaction (both repositories; a refused create leaves it new; settings don't count), and the tabs
  come, on the Log with the new card. While the origin is 'demo', a line above every tab says so, with "Start my
  own": one question, which offers the export first, then an empty 'new' database under a new profile, and the
  welcome screen again. "Open the demo" works only on a 'new' database and "Start my own" only on the demo; both are
  below the Repository, on the driver, in one transaction (`repository/start.ts`), keep this device's look and the
  language (not the Log's list, which names a list of the database that goes), and reload the page. An import fills
  a new database as it fills an empty one.

**The closing check** (step 5.14)

- A template's name, description or level that an edit (or a create) changes to words of the user's own stops
  following the template in the repository itself, whatever the draft's flags or keys say; the form already did so.
  Words that are the template's in either language still follow it, and words left as they were keep their flag, so
  a row written with older template words doesn't lose it through an edit of something else. A template's level has
  no description: one typed or changed makes the level the user's, in the form as in the repository, while one
  stored (from a file) and left as it was keeps the key. Words this version doesn't know (a template or a level from
  a later one) follow while they read as stored, an empty description too: opened and saved, a metric writes nothing.
- "Today", for every plan (a pause from today, a Resume that ends it yesterday, the checks of a day), is the user's
  day: before the day-start hour it is still the day before, as the page says. Found at 00:17 with the demo's day
  starting at 4: Resume left the card paused, and "Resume everything" left every card greyed (PR #205).
- Each view's panel is `aria-busy` until the data has loaded.
- A dialog that closes gives the focus back to what opened it (for a choice in a card's menu, the menu's button), unless that is
  gone or something else took the focus meanwhile; Esc and Cancel included. After a save the Log opens on the card,
  its control focused, once it is drawn: the first metric, saved on the welcome screen, is drawn a moment after the
  tabs come.
- **An amount's step** (24 Dec 2026). A typed amount has a step, the size of its − and +: screen 2's "Step", under
  "Limits and step", hidden with "+1 button", where "Each +1 adds" does that job. It starts at 1, and empty means 1; it is
  kept apart from the rating's step in the form. On a metric whose time format is hours and minutes, it is shown and
  read as a time (0:15). The step never limits what is typed: with a step of 0.5, 7.3 is saved as 7.3. Leaving Step
  or "Each +1 adds" with more decimals than Decimals allows raises Decimals to fit; Decimals lowered below that is
  said at its field and not saved, and a step with more than 3 decimals is refused in plain words. That rule is the
  editor's, not the model's: a metric saved before it, unchanged in these four fields, is not held back. − and +
  round finely enough for 3 decimals, and the card, the preview and "This week" show the third decimal of a metric
  that has 3. A metric made from a template keeps every field its template's answer sets (the step, the time format,
  what a day with nothing logged counts as), through Back, Next and changes on other screens; another kind of answer
  drops the old kind's fields. Found: Sleep made from its template took a step of 1, not 0.5, and Screen time no
  longer read 3:45. Metrics made so before this keep a step of 1, which the user can now change (no migration).
- **Ratings** (24 Dec 2026). The templates Mood, Energy and Stress go from 1 to 10 in steps of 0.25, so they open with
  the slider; the creator can still change the range and the step before saving, and metrics already made keep
  theirs. The number above the slider keeps its place while it moves: it always shows the decimals of the rating's
  step (7.00 and 7.25 in 0.25s, 7.0 and 7.5 in halves, 7 in whole steps; a comma in Spanish), in a box as wide as the
  widest value of the range and aligned to its end, so its digits, "/ 10" and Clear never move, and going from "not
  rated" to a value changes neither the card's height nor the slider's length; the same on cards, rows and the
  creator's previews. Only this number: averages, Stats, Records and "This week" keep their usual numbers (no
  trailing zeros). Found: on a card "/ 10" moved by 33 px between 7 and 7.25. Of the other numbers that change while
  the user presses: the count of +1 taps still being saved pushed "+1" by up to 22 px with a step like 0.25, and now
  has room for 99 taps in any step; "x / y done" keeps the width of all done, so it doesn't grow by a digit as the
  user answers. The box between − and + (fixed width) and "This week" (its card's height measured the same) moved
  nothing. Choosing between buttons, slider and number is the Redesign's (step R.4b).
- **Rows** (24 Dec 2026, step R.4c). The Log draws a row where this file says a card, with the same rules for what is
  stored, counted and refused. How each row looks and is answered is in [`design/log.md`](design/log.md).
