# 0016. A metric's history, and undo as a change of its own

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

From step 5.4 the user creates and changes metrics in the app. The spec (`docs/specs/metric-creator.md`) says every
change can be undone from the metric's History. The plan round added two rules:

- "From a day" means from that day on. A change dated before a later version also reaches that version, field by
  field, unless a change set that field on it.
- An undo follows the same rule. Undoing a change that added a version also takes its fields out of the later
  versions that only copied them.

ADR 0013 made the `metric_changes` table: one row per change, with `field`, `before`, `after` (JSON), `valid_from` and
`device_id`, and no `deleted_at`. It left what the JSON holds open.

We considered three ways to undo:

- Only the newest change. This is simple, but a rename made after a goal change could never come off, and a phone
  and a computer syncing later would fight over "the newest".
- Snapshots: store the whole metric before each change, and an undo goes back to one. This throws away every later
  change, and a snapshot of a metric with years of versions is large.
- Field by field. Each change records exactly the columns it wrote, and an undo writes them back.

The third is the only one that lets a later change stay while an earlier one comes off.

## Decision

We will keep a metric's history in `metric_changes`, one row for each create, edit and undo, in the same transaction
as the change. History rows are never edited or deleted. Only erasing the metric (step 5.6) removes them.

What a row holds:

- `field`: what kind of change it is: `create`, `edit` or `undo`. Archive, delete, restore and erase come in 5.6.
- `valid_from`: the day the change's dated parts apply from.
- `before.rows` and `after.rows`: every row the change touched, keyed `table/id`, with the columns it changed and
  their values before and after. A row the change inserted has `null` before, and its columns after.
- `after.own`: for each version the change inserted, or whose own fields it changed, the fields that version owns,
  each with the id of the change that set it. `before.own` holds them as they were before. A version owns the fields
  its change set. It takes every other field from the version before it, so a change dated earlier reaches it.
  A version with nothing on record owns what differs from the version before it.
- `after.undoes`: for an undo, the change it takes back.
- `after.fields`: the fields in words, for History (`name`, `unit`, `goal`, `levels`…), before and after.

An undo is a new change, planned like an edit:

- Each column the change wrote goes back, if it still holds what the change wrote. A column a later change wrote
  again stays as that change left it.
- A version the change made is removed, and one it replaced comes back. A later version loses the fields the change
  set on it, and takes them from the version before it again.
- Goal rows and levels the change added are removed, and those it removed come back.
- The result goes through the one validator. If it doesn't fit, nothing is written, and the message names the later
  change to undo first.
- Undoing an undo puts the first change back. The "created" entry has no undo: removing a metric is Delete.

The order of the metrics (Move up, Move down) is not history: moving back is its undo. A change of category is.

The planners that write these rows are pure (`repository/edit.ts`, `repository/undo.ts`), so `LocalRepository` and
the fake carry out the same plan, the editor can preview it before saving, and the demo writes its metrics through
it.

## Consequences

- Any change can be undone on its own, in any order, as long as the result still fits: the user never has to undo
  newer work to fix an older mistake.
- Every row a change touched is named in its history row. A change of a metric with years of versions stays small.
- History grows with every change and is kept. A metric changed every day for years has thousands of small rows,
  which is fine for SQLite. Erasing the metric is the only way to remove them.
- The JSON is read by this app alone. A history row a later version wrote in a form this one can't read is kept and
  shown as no change, never refused.
- Sync (Phase 10) merges history rows like any other insert-only rows. Two devices undoing the same change offline
  give two undo rows: the second finds nothing left to take back.
- No logged value is ever written by a change or an undo. Values logged under a version an undo removes keep
  pointing to it and are read with a mark, so the undo's preview says how many can stop counting.
