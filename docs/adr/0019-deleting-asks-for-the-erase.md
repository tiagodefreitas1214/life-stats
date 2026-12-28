# 0019. Deleting asks for the erase

- **Status:** Accepted; its two questions replaced by one in [0025](0025-one-question-before-deleting.md)
- **Date:** 2026-12-23
- **Supersedes** one point of [0013](0013-data-model-version-1.md): "Erasing exists only as an explicit, separate
  action by the user". Erasing is still explicit, never automatic, but it is no longer separate: the delete asks for
  it. Everything else in 0013 and 0015 stands, the 7 days included. It serves step 5.9b of
  [`docs/specs/metric-creator.md`](../specs/metric-creator.md), whose "Clarifications" are part of it.

## Context

Step 5.6 built two actions:

- **Delete**, at once from a card's menu, with Undo in the message. The metric was hidden, and every value kept, with
  no end.
- **Erase**, a separate button in Settings → Deleted metrics: the counts, the export, the name typed, then 7 days
  before it happened.

In use that is two steps for one wish. A deleted metric stays forever unless the user finds a second button, so data
the user meant to remove stays. Step 5.9b also deletes a whole category with its metrics, which needs one clear
question about everything that goes.

Options:

- **Keep them separate.** The user decided against it for 5.9b.
- **Erase at once.** No way back after a mistake.
- **The delete asks twice and asks for the erase, 7 days ahead.** Chosen.

## Decision

- **A metric or a category with something logged** is deleted only after two questions:
  1. What goes, counted ("Mood: 5 metrics, 640 values on 134 days", the names, their goals and History, its lists and
     chains), the day it is erased for good, and where to restore it until then. It offers the export, and "Archive
     instead" as the button that stands out (not for something already archived).
  2. The name typed as it is shown. Delete stays off until it matches.

  Neither question alone deletes anything. The repository refuses a delete without the name typed when something was
  logged (`issue.deleteName`), so no other caller can skip the question.
- **Nothing ever logged** (no value and no +1 tap, deleted rows included): deleted at once, with Undo in the message.
  So is a category whose metrics all have nothing logged. They still wait their 7 days in Deleted.
- **One transaction** writes `deleted_at`, one erase request per metric, and one for a category. Restoring cancels the
  requests in the same transaction. `eraseDue` carries out the due ones as the database opens (0015's 7 days).
- **A category takes its live metrics with it**, each marked `deleted_with` (0018). Restoring the category brings back
  exactly those, never one deleted before it. A metric restored on its own comes back in "Other" (or in its category,
  if that is live again), its erase cancelled, and the category's erase goes on without it.
- **Archiving a category** works the same way with `archived_with`, and needs no question: nothing is lost.
- **"Other"** can never be deleted or archived.
- **What goes:** the separate Erase button, and the repository's `setDeleted`, `requestErase`, `cancelErase` and
  `eraseSummary`. In their place: `deleteSummary`, `deleteMetric`, `restoreMetric`, `deleteCategory`,
  `restoreCategory` and `setCategoryArchived`.

## Consequences

- One step instead of two, and nothing is kept forever after a delete, unless the user restores it.
- Still safe: two questions, the name typed, the export offered, and 7 days to restore with every value, goal and
  History entry.
- Harder: someone who deletes meaning "hide" loses the data after 7 days. "Archive instead", the first button, and
  the words of the first question are there for them.
- The quick Undo after a delete is now only for what had nothing logged. Anything else comes back with Restore, in
  Settings → Metrics → Deleted, until its day.
- With sync (Phase 10), the requests travel like any row, so every device carries out the same erase (0013).
