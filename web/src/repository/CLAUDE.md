# repository/: the only way to the data

The interface is `types.ts`. Two classes keep it, `LocalRepository` (`local.ts`, the data model's rows on a driver of
`db/`) and `MemoryRepository` (`memory.ts`, the fake of the tests and the demo in memory). The files beside them each
plan one kind of change as rows to write (`writes.ts`), with no I/O, and say how in their first comment.

## What must stay true

- **Both repositories carry out the same plans**, so they can't drift apart: `save.ts` for a day's answers, `edit.ts` and
  `undo.ts` for a metric, `lifecycle.ts`, `pauses.ts`, `categories.ts`, `lists.ts`, `events.ts`, `tags.ts`, `yearGoals.ts`. A new
  method goes in both, on one plan, in a test that both pass on `testing/repositories.ts`, and in `failEachStatement` of
  `local.test.ts`. `combinations.test.ts` then
  runs the steps together, and 120 of them in a seeded random order; `yearGoalCombinations.test.ts` does it with the goals, on both
  at once.
- **Each save is one transaction**, its History entry included. Nothing is removed for good but by `eraseDue`.
- **A logged value never changes** when a metric does. It keeps its version, its level and its number (ADR 0015).
- **What may be saved is decided here**, in `rules.ts` and `metrics/validate.ts`, with a value's own checks in
  `save.ts`, never in the page alone. The editor runs
  the same planner before saving (`getEditContext`), so the two can't disagree.
- **"Today" is the user's** (`userToday`): it follows the day-start hour, 4:00 unless `dayStartsAtHour` is stored, as the
  page's `today()` does.

## Traps

- **`getDefinitions` has everything a metric ever had**, replaced versions too, since an old value may still point to one.
  The deleted metrics are apart (`deleted`), and so are the deleted categories with the metrics that went with them
  (`deletedCategories`). **`getLog` includes deleted metrics' values.**
- **`saveValues(day, answers)` changes only the metrics named.** A +1 metric's lower total that is what is left without its
  newest taps takes those back, and the others keep their times.
- **`clearValue` and `undoClear`** take back all that a day holds for a metric, and put back exactly those rows.
- **`deleteDay`** deletes the values of the metrics the Log shows, not every row of the day.
- **`logged_days` counts for the user's today only** (`planSameDay` in `save.ts`, in the same save): what is filled in for
  a past day never adds one (ADR 0021).
- **A skip of the whole day is one mark** (`Skip.metric` null), apart from each metric's own.
- **`editMetric` sends the whole metric** as it should be, a `MetricDraft`. A `newCategory` in it is made in the same
  transaction. A goal counts from the edit's day or since the start (`goalFrom`).
- **A template's words stop being followed** once its name, description or a level is changed to the user's own, whatever
  the draft's flags say (`ownWords`).
- **What makes a version and what doesn't:** presentation changes in place; the rest starts a version from a day and
  reaches the later ones field by field, except the fields each of them owns (`versions.ts`).
- **`moveMetric` into another category** (`toCategory`) is a History entry; moving within one, categories and lists are not
  history.
- **Archiving or deleting a category takes its metrics**, marked `archived_with` or `deleted_with`, and bringing it back
  returns exactly those. A metric unarchived alone wakes its category; one restored alone from a deleted category lands in
  "Other". "Other" itself is never archived or deleted.
- **A delete of something logged needs the name typed as shown** (ADR 0019, 0025), compared by `isNameTyped`, which the page
  uses too, in either language of a template's name. The erase is asked for in the same transaction, and a restore
  cancels it.
- **An erase, 7 days later, finds its tables from the model's links** (`whatGoes` in `erase.ts`), so a new table that names a metric
  or a year goal needs its link declared in `model/schema.ts`. Events stay and lose the link.
- **Pausing:** a metric already paused then, or not paused today on a resume, is left as it is and named in the answer.
- **Tags** (`tags.ts`): only the user's own can be made, changed or deleted. An event names a tag by `tagKey`, and one that isn't there
  is refused. **Deleting one hides its row alone**: the links stay, read as none, and an edit of the event leaves them, so its
  Undo brings it back everywhere. The Undo is refused when another tag took the name.
- **Year goals** (`yearGoals.ts`, `yearGoalHistory.ts`, `yearGoalUndo.ts`, `yearGoalWriting.ts`):
  `editYearGoal` sends the whole goal, its items included. The
  plan builds the goal as it will be, checks it whole (`goals/validate.ts`, then what may still change, `changeIssues`) and writes the
  rows that differ. No change of a goal makes it reached or takes it back: only what is written in it does, or its end. A goal has no
  versions, and **what is written in it is not in its History**. All that can be done with one is a `YearGoalStep`, planned by `planStep`: a new
  one goes there, so `yearGoalEffect` can say what it would do before it is saved. `setGoalTotal` answers with what its Undo needs, and
  `effect.takes` says which entries a lower total takes back. A step that writes in a goal reads only that goal's rows (`WRITES_IN` in
  `local.ts`), so one press costs the same with one goal or with 200.
- **The end of a goal** (`yearGoalEnds.ts`): each step is for some groups only (`goals/groups.ts`) and is refused in the others; one
  already done writes nothing. All are in its History, and only more time is undone from there. `repeatYearGoal` makes another goal
  from `draftAgain`, which the page can use too, and leaves the old one alone.
- **The event of a reached goal** (`yearGoalEvents.ts`) is written by `planStep`, in the step's own transaction, with an id that comes
  from the goal's. A step that takes a goal back while its event is shown is refused unless it says 'keep' or 'remove'.
  `deleteEvent` of one turns the goal's switch off, and `restoreEvent` on.
- **A new day** (`newDay.ts`), as the database opens and with the page open: `eraseDue` first, then `settleYearGoals`, for the goals
  reached because their term ended or two devices came together (`twoDevices.test.ts`). A deleted goal makes no event.
- **A cue** ("After Coffee: Journal") is never the metric itself and never a circle; an end archived or deleted only hides it.
- **`logList`**, the Log's open list, is a device setting: 'all' or a live list, checked here.

## Starting (`start.ts`, below the Repository, on the driver)

- An empty database is 'new' (the welcome screen). The first metric, event, tag or year goal saved marks it 'user', in the same
  transaction. The demo is made only when the address asks: `?demo-days=150`, and `&demo-metrics=200` for the speed tests.
- **An older schema's demo or new database is made again. A user's is refused and never changed:** there are no migrations
  before 0.7.0 (ADR 0015).
- A demo, and never another origin, is filled again when the address asks for another size. `startDemo` works only on 'new',
  and `startOwn` only on the demo; each is one transaction that keeps the look and the language.
