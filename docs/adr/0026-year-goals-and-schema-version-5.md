# 0026. Year goals and schema version 5: a goal's result is worked out, never stored

- **Status:** Accepted
- **Date:** 2026-12-29
- **Extends** [0021](0021-schema-version-4.md), [0018](0018-schema-version-3.md),
  [0015](0015-goals-defaults-and-schema-version-2.md) and [0013](0013-data-model-version-1.md), and **supersedes the year
  goals of 0013** (its tables `year_goals`, `goal_entries`, `goal_items` and `goal_tags`, and its rows about them).
- The rules it serves are in [`docs/specs/year-goals.md`](../specs/year-goals.md).

## Context

0013 gave the year goals their tables before anyone had decided how they work: a goal of one calendar year, with a stored
state and a kind "limit". Nothing ever wrote one. The rules decided since don't fit them:

- a goal lasts what the user says, from days to years, or until it is reached;
- two devices can each add while offline, and together get to the number, with nobody there to mark it as reached;
- there are no goals to stay under a limit: a metric with a yearly goal does that better.

A stored state is the weak point. It has to be right after every entry added, changed or deleted, after every change of the
number or the term, when a day ends with nobody looking, and after a sync that neither device saw. One forgotten case and the
goal says something its own entries deny.

Nothing real is stored in version 4: the user's log stays in 0.2.0 until 0.7.0. As in 0015, 0018 and 0021, this is a new
schema version, not a migration.

## Decision

We will use **schema version 5**: the tables of version 4, with these changes.

| Table | Change |
| --- | --- |
| `year_goals` | New columns: `name`, `why`, `tag_id`, `icon`, `color`, `first_day`, `last_day`, `counts`, `decimals`, `time_format`, `reminders`, `reminders_from`, `checked_on`, `on_timeline`, `done_on`, `done_words`, `abandoned_on`. `kind` is 'sum', 'value', 'average', 'checklist' or 'once'. Gone: `year`, `title`, `note`, `position`, `measure`, `state`, `closed_on`, `archived_at` |
| `goal_entries` | `amount` is always there |
| `goal_items` | `title` is now `name`, and `note` is new |
| `goal_changes` | New, synced: a goal's own History, as `metric_changes` is a metric's |
| `goal_tags` | Gone: a goal has one tag, `tag_id`, or none |
| `events` | `goal_day` (new): the day the app last gave the event of a goal reached |

### What is worked out, and what is stored

- **Progress, whether a goal was reached and on which day, and whether it is going well are worked out** from the entries, the items
  and the term each time they are read, in `web/src/goals/`, with no I/O.
- **Only what the user alone knows is stored:** the day of "I did it" (`done_on`) and the day it was abandoned (`abandoned_on`).
- **The event on the Timeline is stored,** because the user can change its words, tags and day. Its id comes from the goal, so there is
  one however many devices make it. `goal_day` remembers the day the app gave it: while the event's day is the same, it follows the
  goal; when it isn't, the user moved it, and it stays.

### The rest

- **A time is a whole number of its smallest unit:** seconds for minutes and seconds ('ms'), minutes for hours and minutes ('hm'). A
  metric's 'hm' stays what it was, a number of hours.
- **`checked_on` starts as the day the goal was made.** Reminders from before it are then never shown, with no rule of their own.
- **`reminders_from` is the day the last day was last changed,** and the reminders are spread from there. Null: from the first day.
- **One validator** (`goals/validate.ts`) checks a goal with its entries and items, for the page, `checkModel`, the import and later
  sync. It knows no "today": that a day isn't in the future, and what may still change, is the repository's to say.
- **A goal has no versions.** Its History keeps the columns before and after each change, and its Undo is one more change.
- **A goal and an event share the tags.** Deleting a tag marks its row alone: the links to it stay and are read as not there, so its
  Undo brings all of them back.

An older database is handled as 0015, 0018 and 0021 say: the demo's and an empty one are rebuilt, and one marked 'user' is refused,
untouched, with a message that says what to do.

## Consequences

- Two devices that add offline agree as soon as their rows are together, whatever the order. Nothing has to be repaired.
- Everything that shows a goal has to read its entries. A goal has tens of them, seldom hundreds, so that is cheap.
- **Two devices can together leave what neither would allow alone:** a term made shorter on one and an entry after it on the other; an
  item taken out on one and more asked for on the other. The calculations count only what is within the term, and never fail. Phase 10
  has to decide how a sync says so, because `checkModel` finds it.
- An export of version 4 is refused, as every older one is.
- Anything logged by hand in the development app or in the browser with version 4 is refused after this change.
