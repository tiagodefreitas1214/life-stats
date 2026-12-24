# 0018. Schema version 3: categories as rows, and room for archive, delete, pause, templates and the welcome

- **Status:** Accepted; extended by [0021](0021-schema-version-4.md)
- **Date:** 2026-12-23
- **Extends** 0013 and 0015 and changes only the parts listed below. It serves steps 5.9 to 5.13 of
  [`docs/specs/metric-creator.md`](../specs/metric-creator.md), whose "Clarifications" are part of it.

## Context

The last steps of Phase 5 let a new user start from an empty app and let someone with many metrics organise them.
Schema version 2 can't hold six things they need:

- **"Other" was made up by the page.** It had no row, so it couldn't be renamed, recoloured or moved, and two devices
  would each have their own.
- **A category can't be archived**, and nothing records which metrics went with a category when it was archived or
  deleted. Bringing the category back must return exactly those, not one archived or deleted on its own before.
- **A deleted category can't wait for its erase**: an erase request names only a metric.
- **'paused' was a stored state** beside `metric_pauses`. Paused is worked out from the pauses and the day (step 5.11a),
  so the stored state could only disagree with it.
- **A template's words can't follow the app's language.** A metric made from a template keeps the words of the day it
  was made, with no way to tell they were the template's and not the user's.
- **An empty database is filled with the demo at once.** The welcome screen (step 5.13b) needs a database with
  nothing in it yet, that says so.

Nothing real is stored in version 2: the user's log stays in 0.2.0 until 0.7.0. So, as in 0015, this is a new schema
version, not a migration. One version for all of steps 5.9 to 5.13 means each later step works on the final schema.

## Decision

We will use **schema version 3**: the same 26 tables, with these changes.

| Table | Change | Used from |
|---|---|---|
| `categories` | `archived_at` (new): a category can be archived, never "Other" | 5.9b |
| `categories` | "Other" is a row: `key` 'other', id `derivedId('category', user_id, 'other')`, so two devices make the same row. Exactly one live "Other" per profile (`user_id`), never archived or deleted. An empty `name` shows the page's word for it, in the app's language; a name typed by the user wins | 5.9a |
| `metrics` | `archived_with`, `deleted_with` (new, optional links to `categories`): the category a metric was archived or deleted with | 5.9b |
| `metrics` | `name_from_template`, `hint_from_template` (new, 0 or 1): the name or hint shows the template's words in the app's language until the user changes it. The row keeps the words of the day it was made | 5.13a |
| `metric_levels` | `key` (new): the template's level ('none', 'low', …), whose name and hint follow the language until changed | 5.13a |
| `metrics.state` | 'active' or 'archived': 'paused' goes | 5.11a |
| `erase_requests.target` | also 'category' | 5.9a, 5.9b |
| `database_info.origin` | also 'new': nothing in it yet | 5.13b |

- **A metric in "Other" keeps `category_id` null.** The "Other" row holds only its name, colour and place. A metric
  whose category is null or unknown (one from a later version) is shown in "Other".
- **Every new database gets its "Other" row** as it is made (`model/database.ts`). An import brings its own.
- **`checkModel` learns the new rules:** one live "Other" per profile and never archived, the database's own profile
  has one, a category of the user's own has a name, `archived_with` only while archived and naming its own category,
  `deleted_with` only while deleted, the template flags only with a `template_key`, and a metric's live pauses never
  overlap.
- **An older database** is handled as 0015 handles one: the demo's is rebuilt, and one marked 'user' is refused,
  untouched, with a message that says what to do.

Units are not in the table: a template's unit is written once, in the app's language, and is the user's from then on,
because a unit's text decides whether two versions measure the same way.

## Consequences

- Each later step of Phase 5 finds its columns ready; none needs another version change.
- "Other" behaves like any category in every view: it has a place, a name and a colour, and sync will meet one row.
- The demo database of version 2 is rebuilt the first time version 3 opens it; anything added to the demo by hand
  goes with it. A 'user' database of version 2 is refused, which only a test or a hand-made copy can have.
- A rule the database can't enforce lives in `checkModel`, as before: the tests run it after every write.
