# 0011. The data model for local SQLite and Postgres

- **Status:** Accepted; extended by [0013](0013-data-model-version-1.md), which replaces its schema
- **Date:** 2026-12-08

## Context

Every device will keep the log in its own SQLite database, synced through PowerSync with Postgres on Supabase
(0001, 0002). Today's storage wasn't made for that:

- One row per day holds all its values as a JSON object, so two devices changing different metrics on the same day
  would overwrite each other's row.
- Events have numbers from SQLite's counter. Two offline devices would hand out the same number.
- Times are local and carry no zone (`2026-12-08T21:30:00`). On a phone that travels they become ambiguous, and
  Postgres wants a real instant.
- A deletion removes the row, so there is nothing left to sync.
- The metric definitions, categories and event tags live in `config.json`, a file outside the database.

The model has to be settled before Phase 4 moves real data into it and Phase 5 syncs it. It must hold everything
today's export, config and settings hold, and turn back into them with nothing lost, so the Python server and the new
storage can run side by side.

Options considered:
- **Keep a row per day** with a JSON object of values: the smallest change, but syncing at the day level loses edits.
- **One table per metric**: typed columns, but a new metric would need a new table, which sync can't create.
- **One row per value** (day, metric, value), with the metric definitions in their own table: edits to different
  values never collide, and a new metric is just a new row.

## Decision

We will use **one row per value**, in seven tables, defined in `web/src/model/schema.sql`:

- `categories` and `metrics`: what config.json defines. A metric keeps the columns the app sorts and groups by
  (`key`, `label`, `type`, `stat`, `category_id`, `position`). The rest of its definition goes in `options`, as JSON.
- `metric_values`: one value of one metric on one day, unique per day and metric. A value left blank on purpose is a
  row whose value is null.
- `skipped`: the required values left out of Missing data on purpose.
- `events`: the timeline. `legacy_id` keeps an event's old number.
- `user_settings`: one row per setting. settings.json's keys are used as they are, and config.json's other fields
  (start date, event tags, …) go under `config.<name>`.
- `month_goals_archive`: the retired monthly goals, kept read-only for the export.

The same rules hold in every table:
- **Ids** are UUIDs written as text and made on the device, so a row exists before any server has seen it.
- **Times** (`created_at`, `updated_at`, `deleted_at`) are UTC in ISO 8601 (`2026-12-08T20:30:00Z`). A **day** stays
  a calendar date in the user's own time (`YYYY-MM-DD`).
- **Soft delete**: a row is never removed. `deleted_at` marks it, so a deletion syncs like any other change.
- **`user_id`** stays null until accounts exist (Phase 9). Unique keys use `COALESCE(user_id, '')`, so they hold
  before then too.
- **Only SQL that SQLite on Python 3.9 runs**: no `STRICT` tables, no generated columns, no `RETURNING`.

The types map to Postgres like this:

| SQLite | Postgres | Used for |
|---|---|---|
| `TEXT` (UUID) | `uuid` | `id`, `user_id`, `category_id`, `metric_id` |
| `TEXT` (UTC ISO 8601) | `timestamptz` | `created_at`, `updated_at`, `deleted_at`, `reviewed_at` |
| `TEXT` (`YYYY-MM-DD`) | `date` | `day` |
| `TEXT` (JSON) | `jsonb` | `options`, `value`, `tags`, `goals`, a setting's `value` |
| `TEXT` | `text` | names, keys, titles, `month` |
| `INTEGER` | `integer` | `position`, `legacy_id` |

**Conversion.** `web/src/model/convert.ts` turns today's export, config and settings into the model
(`fromLegacy`), and turns the model back (`toLegacy`). Going there and back gives the same data again: a test checks
this on the demo's whole log and on hand-made edge cases.
- Local times become UTC in the time zone they were written in, using `Intl` with no library. The hour the clocks
  show twice in autumn is read as the first of the two. A time inside the hour skipped in spring can't come from the
  server's clock; it would come back an hour later.
- A value logged under a key no longer in the config becomes a deleted metric named after that key, so the value is
  kept.
- Anything the model has no place for stops the conversion with a message. One exception: a day saved with no values
  at all has nothing to keep, so it is left out and listed in the model's `notes`.

Out of scope: versions of a metric's definition over time (step 5.2), the PowerSync client schema and sync rules
(Phase 5), row level security policies (Phase 9). The app doesn't use the model yet: Phase 4 moves the log into it.

## Consequences

- Edits to different values on the same day never collide in sync. A deletion syncs. Two offline devices never pick
  the same id.
- Times are real instants, and a day still means the user's own calendar day.
- The metric definitions become data, so they sync to every device like the log does.
- More rows: one per value instead of one per day, about 20 per day today. Reading a day means gathering its rows.
  That is cheap in SQLite, but the queries in Phase 4 need indexes on `day`.
- `options` holds most of a metric's definition as JSON, so the database doesn't check its fields; the app and its
  tests do.
- Every change has to write `updated_at`, and every read has to skip rows with `deleted_at`. The repository (0002)
  does that, never the views.
- Until Phase 4, the model exists only in tests: the converter and the schema must keep pace with any change to
  today's formats.
