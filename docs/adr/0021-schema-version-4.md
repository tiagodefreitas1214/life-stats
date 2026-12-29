# 0021. Schema version 4: how a question looks on the Log, and the days logged that same day

- **Status:** Accepted
- **Date:** 2026-12-24
- **Extends** [0018](0018-schema-version-3.md), [0015](0015-goals-defaults-and-schema-version-2.md) and
  [0013](0013-data-model-version-1.md), and changes only the parts listed below.
- The screens it serves are in [`docs/specs/design/log.md`](../specs/design/log.md): "The bar" (with
  "In the creator") and "The streak".

## Context

The redesigned Log needs two things that schema version 3 can't hold.

- **How a rating or an amount is answered.** Until now the page decided alone: up to 7 values got a button each, and
  more got a slider. A rating from 0 to 100 is easier to type than to drag, and an amount between two limits, such as
  0 to 6 litres, can be dragged. Only the metric's maker knows which one suits them.
- **On which day something was written.** The logging streak counts the days on which the user logged something that
  same day, so filling in the past never repairs it. A value's `day` is the day it belongs to, not the day it was
  written, and 0013 forbids reading a day from `created_at`, which is a UTC time.

Nothing real is stored in version 3: the user's log stays in 0.2.0 until 0.7.0. As in 0015 and 0018, this is a new
schema version, not a migration, and both changes go in one version.

## Decision

We will use **schema version 4**: the tables of version 3, plus these changes.

| Table             | Change                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `metric_versions` | `log_control` (new): 'bar', 'number', 'buttons', or null for the automatic one                                      |
| `logged_days`     | New table, synced: `day`, and the columns every synced table has. Its id is `derivedId('logged_day', user_id, day)` |

### How a question looks

- **It is presentation.** Changing it is written in place on every version that measures the same way, as the step and
  the words are. It never starts a version, asks no "from when", and touches no value and no goal. It has its History
  entry, and Undo.
- **None stored means the automatic one**, worked out from the version each time it is drawn: for a rating, buttons up
  to 7 values, the bar from 8 to 41 and a number above that; for an amount, a number. The creator shows the automatic
  one already picked, and picking it by hand stores nothing.
- **Only a rating, or a typed amount with both limits, has a choice.** Buttons are offered up to 7 values. A choice
  that doesn't fit the version in force on a day is drawn as the automatic one there, because a metric can have
  versions with different ranges. The validator refuses a choice on a yes/no or on levels.
- The rule and its two numbers are in one place, `web/src/metrics/control.ts`.

### The days logged that same day

- **One row for each day on which something was logged that same day**: a value, a level, a +1, or a "no" pressed on
  purpose. Opening the app and skipping don't count.
- **It is written in the save's own transaction**, by the one plan both repositories run (`planSameDay` in `save.ts`),
  and only when the day saved is the user's today. Saving or deleting a past day never touches it.
- **Taking back everything logged today, while it is still today, removes the row** (a soft delete). Logging again
  brings the same row back.
- **Its id comes from the profile and the day**, so two devices that log the same day write one row, as with a day's
  value. It can't be a mark in `day_marks`: that id allows one whole-day mark per day, and 'skipped' uses it.
- **It names no metric.** Deleting or erasing a metric later doesn't change the days on which the user logged.

### The day starts at 4:00

The day starts at 4:00 for everyone unless `dayStartsAtHour` is stored, in one constant (`DAY_START`, `model/day.ts`).
0013 already said so, but the page and the repositories used midnight when nothing was stored, and only the demo stored 4. The demo no longer stores it. Skipping whole days uses the same day.

An older database is handled as 0015 and 0018 say: the demo's and an empty one are rebuilt, and one marked 'user' is
refused, untouched, with a message that says what to do.

## Consequences

- The Log, the creator's preview and the creator's "Try it" draw the same control from the same rule.
- The streak counts from the first day logged with this version, because nothing older says when it was written. The
  demo has made-up rows for most of its days, and leaves out a few as if they had been filled in later.
- An export has one more table and one more column. An export of version 3 is refused, as every older one is.
- When two devices are offline on the same day and one of them takes back all it logged, the last write wins and the
  day may stop counting although the other device logged something. Phase 10 can work the row out again after a sync.
- Anything logged by hand in the development app or in the browser with version 3 is refused after this change.
