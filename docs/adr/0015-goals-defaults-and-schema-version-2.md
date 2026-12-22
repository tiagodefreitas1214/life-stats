# 0015. Goals, defaults and schema version 2

- **Status:** Accepted
- **Date:** 2026-12-22
- **Extends** 0013 and changes the parts listed under "What changes from 0013". It serves the design in
  [`docs/specs/metric-creator.md`](../specs/metric-creator.md) (step 5.1), whose "Clarifications" are part of it.

## Context

Phase 5 lets anyone create, change, archive and delete their own metrics. Schema version 1 (0013) gave every step of
that lifecycle a place. Its metric columns, though, were the old config turned into rows, and four things in them
don't fit the design:

- **Goals.** `floor`, `target` and `frequency` can't say any of these:
  - "between 7 and 9 h";
  - "at least 7.5 h on 5 days a week";
  - "Monday, Wednesday and Friday";
  - "every 14 days";
  - "none at all".

  What a day had to reach lived elsewhere, in `metric_versions.threshold` and `stat`.
- **Quitting was a kind of metric** (`metrics.kind` 'quit'). In the design it is a goal: "none at all".
- **Defaults were stored.** Saving a day wrote a row for every metric, with its default wherever nothing was typed, so
  the app could no longer tell what the user really logged. The same save also rewrote old values' `version_id`, and
  could take back +1 taps.
- **Every view read old days with today's definition.**

Nothing real is stored in version 1: the user's log stays in 0.2.0 until 0.7.0. So the fix is a new schema version,
not a migration.

## Decision

We will use **schema version 2**: the same 26 tables, with the metric columns below. `web/src/model/` keeps its files
and roles (0013). `checkModel` learns every new rule, and one validator (step 5.3) checks a metric's whole definition
for the editor, the import and later sync.

### The columns

| Table | Column | Version 2 |
|---|---|---|
| `metrics` | `kind` | goes: quitting is a goal |
| | `required`, `required_from` | go: `required` moves to `metric_versions` |
| | `tracked_from` | goes: a metric's first day is its first live version's `valid_from` |
| | `better` | new: 'higher', 'lower' or 'neither' (the default), which way is good |
| | `summary` | new: 'total' or 'average', set when the metric has an amount version, null otherwise. Ratings always average; yes/no and levels count days |
| `metric_versions` | `stat`, `threshold`, `counts_as_done`, `plain_count` | go. What a day must reach is the goal's target, and "which way is good" decides what `plain_count` and `counts_as_done` did |
| | `required` | new: 0 or 1 |
| | `when_blank` | new: 'default', 'blank' or 'last', for an optional metric |
| | `empty_value` | stays: the number a default counts as (a yes/no's No and a +1's nothing are 0). Null for levels, whose default is the lowest-score level in use on that day |
| | `min_label`, `max_label` | new: the words at a rating's ends |
| `metric_goals` | `floor`, `frequency` | go |
| | `measure` | new: 'day', 'total' or 'average' |
| | `direction` | also takes 'between' and 'none' (none at all) |
| | `target` | the goal: a number, 1 for a yes/no, a level's `score` for levels. Null with a direction other than 'none' ends the goal. With 'none', `target`, `target_high` and `ideal` are always null, for every answer |
| | `target_high` | new: the top of 'between' |
| | `ideal` | new: optional, beyond the target in its direction; a number of days when `days_count` is set |
| | `days_count`, `days_limit` | new: a number of days in the period, 'at_least' or 'at_most' |
| | `weekdays` | new: a bitmask, Monday 1, Tuesday 2, … Sunday 64, whatever day the week starts on; null: every day |
| | `every_days` | new: 2 to 365 |
| | `strict` | new: 0 or 1, for "none at all" |
| `metric_values` | `value` | null for a level, which is read through `level_id`; a number for every other type. A live row always holds one of the two |
| `categories`, `lists`, `tags`, `metric_levels` | `color` | new |

The spec's proposed names are kept. They are joined by `metric_versions.required` (instead of a flag on `metrics`),
a `weekdays` bitmask, and the columns that go: `tracked_from`, `required_from`, `counts_as_done` and `plain_count`.

How one goal row reads:

| Goal | Its columns |
|---|---|
| Reach, stay under, stay between | `measure` 'day', `direction` and `target` (and `target_high`), `period` 'day'; optionally `weekdays` or `every_days` |
| Number of days | `measure` 'day' with `days_count` and `days_limit`, `period` 'week' or 'month'. The day's condition is `direction` and `target`: a yes, "at least 7.5 h", "above None" |
| Total, average | `measure` 'total' or 'average', `direction`, `target`, `period` 'week', 'month' or 'year' |
| None at all | `direction` 'none' and `strict` |

### Defaults are read, never stored

- **A day with nothing logged is worked out when it is read.** It shows the default, blank, the last value, or
  unanswered (a required metric), and the reading always says which. One function answers "what does this metric say
  on this day", with each value read under its own version.
- **What each answer offers,** from the design's table:
  - a yes/no defaults to No, and a +1 amount to 0;
  - a typed amount stays blank, or defaults to 0, or keeps its last value;
  - a rating stays blank;
  - levels default to the lowest-score level in use on that day, or stay blank;
  - a required metric has no default.
- **Counting.** A default counts in stats, goals and streaks from the first day. A kept last value is only shown.
  Correlations leave out days with nothing logged at all.
- **Saving writes only what the user touched** (`saveValues`). An untouched value keeps its version, and +1 taps
  change only through taps and hand corrections.
- **A day's total** is its live typed value plus its live taps, whichever version is in force. Values of another type
  or unit are never added. When a typed value replaces a day's taps, `saveValues` soft-deletes them in the same
  transaction.
- **Where the data starts is derived:** the earliest first day of any metric, or the earliest logged day if that is
  earlier. The Log has no lower limit.

### Versions: what starts a new one

- **From a day, as a new row:**
  - type, and typed or +1;
  - a unit of another size;
  - a rating's lowest and highest;
  - `required`, `when_blank`, `empty_value`.
- **Edited in place** on every version that measures the same way (the same type and the same unit text):
  - the unit's spelling, and the words;
  - decimals, the step, and the +1 step;
  - an amount's limits;
  - the time format.

  The engineering plan's rule "a version row is never edited once a value uses it" now holds for the first group
  only. Either way, an edit is one transaction and one `metric_changes` row.
- **Turning `required` on or off "from a day"** sets it on the version that starts that day and on every later one.
- **Averages split** only at a new type or a unit of another size.
  - Two versions with different unit text always mean a unit of another size, because the editor asks which one is
    meant.
  - Ratings with another range don't split: they are compared by percentage.
- **Two changes on the same day.** There is one live version per metric and `valid_from`.
  - A version replaced on the day it starts is soft-deleted and stays readable: the values logged under it keep
    pointing to it, and the definitions load deleted versions.
  - `checkModel`'s uniqueness counts live rows only. The same holds for goals.
- **Levels by score.**
  - The live levels of a metric have different scores.
  - A level goal is read by score.
  - The "none" level of a day is the lowest-score level in use on it: `from_day` on or before the day, and
    `retired_from` after it or empty. It is the default and the line above which a level is a slip, so retiring
    "None" never turns old "Low" days into non-slips.
  - Re-ranking levels (5.4) changes their scores and never a logged row. Only a re-ranking the user confirms changes
    past days.
- **A goal belongs to its measurement.**
  - When the type or the unit's size changes, the old goal ends on that day, unless the same edit sets a new one.
  - `checkModel` reports a live goal that doesn't fit the version in force.
  - A week, month or year in which the measurement changed is judged only on the days of the new one. Like a metric's
    first period, it counts only if it is met.

### Ratings are compared by percentage

- A rating's percentage is (value − lowest) ÷ (highest − lowest), each value with its own version's range.
- Averages, charts, records and correlations use it, shown on today's range. The stored value never changes.

### Quitting is a goal

- **`metrics.kind` goes.** "None at all" is a goal row.
- **A slip** is a yes, an amount above 0, or a level above that day's "none" level.
- **What breaks the streak:** the second slip within 7 running days, or the third within 30. With `strict`, the first.
- **Phase 6:** `quit_periods` and `metric_costs` stay as they are, for the live counter and the money saved. They
  belong to metrics whose goal is "none at all".
- **Records:** its rule "never rolling windows" gets one exception, slips. An optional metric's default now counts in
  Records too.

### An older database

`SCHEMA_VERSION` is 2. On opening a version 1 database:

- **Origin 'demo':** replaced in one transaction: every table dropped, then the new demo written. The native
  authorizer (0012) already allows `DROP TABLE`.
- **Origin 'user':** refused with a message saying that nothing was changed. There are no migrations before 0.7.0.
- **An export of version 1** is refused by the import, as any other schema version is.

### Settled with this ADR

- **Erase waits 7 days** and can be cancelled. 0013 left that length to Phase 5.
- **Weekdays** are counted from Monday in the bitmask. `checkModel` accepts 1 to 127.
- **The settings `requiredFrom` and `startDate` go.** Each version's `required` is the only rule for what is asked,
  and the start is derived. Only the demo and the tests set them.

**Types in Postgres:**
- the new text columns become `text`;
- `target_high` and `ideal` become `double precision`;
- `days_count`, `every_days` and `weekdays` become `integer`;
- `required` and `strict` become `boolean`.

### What changes from 0013

- **Its features table:**
  - "Measurement versions" loses `stat` and gains `required`, `when_blank` and the rating's words;
  - "Goal history" uses the goal columns above;
  - "Quit metrics" no longer uses `metrics.kind`;
  - "Levels with ids" stores no score in `metric_values`.
- **`metric_values`:** "a value left blank on purpose is a row whose value is null" goes. Clearing a value is a soft
  delete, and a day left blank on purpose is a skip.
- **`metrics`:** `required`, `required_from`, `tracked_from` and `kind` go, as above.
- **Its settings table:** `startDate` and `requiredFrom` leave the user scope.
- **The erase wait** is set, as above. Everything else in 0013 stands.

## Consequences

- **One function reads a day and one judges a goal**, and every view uses them. Old days are read with their own
  version and goal, the app always knows what was really logged, and quitting needs no kind of its own.
- **Reading a day needs the metric's whole history:** versions, goals, pauses and skips. The store caches each
  metric's readings, and `npm run perf` measures it at three points of session 1.
- **Every view is rewritten in step 5.2**, in four PRs:
  - 5.2a: schema and demo;
  - 5.2b: readings, goals, streaks and slips;
  - 5.2c: the Repository, the store and the Log;
  - 5.2d: Stats, Records, Correlations and the Timeline.

  One bridge, marked temporary, lives between 5.2c and 5.2d.
- **The demo grows from 18 to 23 metrics**, so every kind of goal, "which days" rule and "when nothing is logged" rule
  appears at least once.
- **More rules in code, fewer in the data:** `checkModel` and the validator carry which goal fits which answer.
- **A version 1 database is replaced if it is the demo.** A 'user' one is refused and stays untouched, and the user
  moves it by hand. One could be in the dev app's folder, from an import during the Phase 4 checks.
