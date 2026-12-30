# log/ and missing/: the Log and the days to fill in

`LogView.tsx` draws the Log from the top; the rules have no DOM and are beside it, one subject each (`model.ts`, `line.ts`,
`folds.ts`, `first.ts`, `lists.ts`, `next.ts`, `quick.ts`, `streak.ts`, `skipping.ts`, `messages.ts`, `goalBar.ts`).
`missing/` is part of the Log: one line that opens on the days to fill in.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/log.md`, `docs/specs/design/ring.md`.

## Saving with "Done"

- **One press writes at once:** a tick, a word, a level, a value's button, "+1". **What is moved, typed or picked in an open
  row only shows**, until Done or Enter.
- **Closing a row any other way stores nothing**, and a message brings it back with "Recover": a press outside
  (`pressOutside.ts`), Esc, its own button, another row, day or section.
- **`session.ts` keeps two things apart and never mixes them:** the writes, on one queue, in the order they were made and one
  at a time; and the open row with what it shows. A write's answer is in the store before the next one starts, so 20 quick
  taps are 20.
- **Only what was answered is stored.** A default shows quiet and is stored only when it is kept or changed.
- A save that failed is a message that stays in view, with Retry. How the save went is in the top bar on a laptop, and at
  the foot on a phone.

## The row

- **A row is drawn with the version in force on the open day**, and is fed by props: the Log gives it the store and the
  session, the creator and the parts page a trial that stores nothing (`useTrial.ts`). So nothing in a row may read the
  session by itself.
- **Its line** is read from the store (`keptLine`, kept until that metric changes) or from a log of its own, never five years
  of days for each row.
- **Its name opens its menu, and so does the "⋯".** While the row is open, its name closes it, and only the "⋯" opens the menu.
- **Nothing moves under a finger:** opening keeps the row's top where it was (`KeepTop.tsx`), and a number that changes stands
  in a `Steady`.
- **How a rating or an amount is drawn is `controlOf`'s** (`metrics/control.ts`). The bar's number shows its step's decimals.
- **The check of a tile never celebrates a slip** (`wordSigns` in `model.ts`).
- What a metric's menu and a category's offer is decided in `editor/choices.ts`, for every place where they open.

## The cards

- **A category's count is of the metrics that wait for an answer:** required, or blank without one (`folds.ts`). It counts
  every one of them, those a list hides too.
- **A card folds by hand, or by itself on today's Log only** once nothing in it is left to answer, no row of it is open and
  everything is saved. Nothing about folding is stored. With one or two metrics (`first.ts`) nothing folds by itself.
- **Two columns from 1000 px wide** (`components/useWide.ts`), and one with one or two metrics.
- **The important ones come first** in each category (priority 'high'; `importantFirst` in `metrics/defs.ts`), each part in the
  user's order, or the list's.
- **A list** shows its metrics in its own order within each category; a line says how many it hides still to answer, and
  "Delete the whole day" says how many values are not on screen.
- **"Next: Journal"** never opens or moves anything until it is pressed. Pressed, it opens that row and takes the focus to its
  control; a list that hides it gives way to "All". It is only for what is still to answer, not skipped, paused or archived,
  and a yes or no offers it only after a Yes.

## Skipping, pausing, and Stats

- **Skip is only offered while nothing is logged that day.** A metric's own skip has "Ask again" on its row; the whole day's
  is at the Log's foot, and with a list open it says "Skip the whole day". A logged value always wins over a skip.
- **A paused row** says until when and has Resume only while the pause covers today.
- **Pressing the ring or the drawing** opens the metric in Stats on the days around the open one (`toStats.ts`, `rangeAround`).
  With a year goal pressed on the notice, it is the only change of view that adds a step to the browser's history: Back returns to the
  day and the place kept in that entry (`shell/logPlace.ts`).

## The days to fill in (`missing/`)

- **`days.ts` has two parts, in `toFill`:** the unanswered days of a required version, the important ones first in each day; and
  the days with nothing logged at all, in runs (`nothingLoggedRuns`), which "Nothing to add" skips whole.
- **The dots of the Log's calendar read `toFill` too**, for the month on screen only.
- **`nothingLoggedIn` counts by itself**, for Stats' line under the main chart and the incomplete months of Months at a glance.
  When what counts as a day with nothing logged changes, change both together.
- **The year goals that wait to be checked are on it too** (`GoalsToCheck.tsx`), first and counted apart: they are never a day to fill in,
  so no count of days, no dot and no streak looks at them. Which ones wait is `waitingGoals` of `goals/reminders.ts`, and what they say
  `waitingSaid` of `timeline/goals/say.ts`. `openWaiting` (`toGoal.ts`) goes to one, and opening it there is what checks it.
- **It opens from four places** (`panel.ts`): the line on the Log, the day's menu, Stats' line, and the old address of Missing
  data.
