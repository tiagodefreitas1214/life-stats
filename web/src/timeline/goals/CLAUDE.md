# timeline/goals/: the year goals on the page

The second side of Timeline. What a goal means, every number and every state of it, is in `web/src/goals/`, with no DOM; what is saved,
in `web/src/repository/yearGoals.ts`. Here is only what the user sees and presses.

**How it looks and behaves:** `docs/specs/design/goals.md`, which wins over its pictures, with `docs/specs/design.md`.

- **The page works nothing out.** A number or a state that is missing goes in `web/src/goals/`, pure and with its test.
- **Every sentence of a goal is in `say.ts`**, and what is said of something written in one in `boxSay.ts`, from those numbers, so a card, the goal, open, and the Log say the same. No sentence
  depends on what the user wrote ("1 a month", never "one book a month"), the unit goes after the number, and no goal is ever called
  failed.
- **In Spanish a goal has its own words** ("Lograda", "Va bien", "Atrasada"), which aren't the metrics'. They are all in `yearGoals.*`.
- **A goal is read through `goalReading(goal)`** of `web/src/data.ts`, which keeps it until the goal changes or a day begins.
- **What isn't on screen isn't drawn again** (`skip` in `GoalsSide.tsx` and `timeline/EventsSide.tsx`), a card only when its goal, the day or its
  looks change (`memo`, with `lookOf` of `shown.ts` in plain texts), and one out of view takes no time (`content-visibility`). With 200
  goals the side opens as fast as the Log: `npm run perf` measures it.
- **The longest names and the largest numbers** are `web/src/testing/goalExtremes.ts`: `e2e/goal-extremes.spec.ts` draws them at 320 px with the largest
  text and finds any letter that is cut. A new thing a goal can hold is added there.
- `GoalCard.tsx` is an active goal, `GoalDrawing.tsx` what it draws, and `GoalGroups.tsx` the other three groups.

## Writing in a goal

- **What is pressed goes through a session** (`session.ts`, as `log/session.ts` does it): the writes one at a time, in the order they were
  pressed, and the one box that is open, which stores nothing until "Done". It has no DOM and no store: a `Desk` says where it writes, and
  on which day. The page's is in `desk.ts`, and `useSession()` gives the one around, so the creator can put a real card on one that stores nothing.
- **What a write will do is asked of `yearGoalEffect`** before it is saved, also whether the event of the goal has to be asked about.
  Every write gives back what undoes it (`carryOut`); a new step goes there.
- **A goal reached from its card stays a card** (`staying`) until `leave()`, when the user goes to the other side or to another section, or until
  another day. Meanwhile it isn't in "Reached" nor in the heading's count.
- **What each goal is written with, and what its box starts from,** is `goals/box.ts`; its number as it is typed, `amounts.ts`.
- **The cards of a line share their two rows** (subgrid, in `styles/goals.css`): the face and the box. So a card that opens leaves the ones beside
  it as high as they were. `content-visibility` would turn that off, so the open one hasn't got it, and the rows are taken by `.goal-place`,
  round each card.
- **An open card's focus, keys and press outside** are `useOpenBox.ts`.
- **The second press of a double one never ticks the next item**, which has just taken its place (`GoalItems.tsx`).

## The celebration

- **When it comes is `celebrate.ts`,** with no DOM and no goals: a `Scene` says what is on screen, and the page's is in `desk.ts` (`pageParty`).
  A session says what it reached (`Desk.celebrate`), only where the user wrote it: never an Undo, a restore, an import or the creator's card.
- **One that its term's end met is celebrated by `see()`,** which reads that it was waiting before the Repository writes that it was seen.
- `GoalReached.tsx` draws it once, from `App.tsx`, over whatever section is open. What it says is `feat` and `goesOnSaid` of `say.ts`.

## A goal, open

- **Which one is open is in `open.ts`** and in the address (`&goal=…`), as a step of its own in the browser's history: `goToGoal()` of
  `desk.ts` opens one, `closeGoal()` closes it, and Back or a reload go through `startGoal()` in `App.tsx`. `OpenGoal.tsx` draws it,
  whatever side is under it.
- **A goal has one box**, on its card or in its sheet, never in both. A box may be of something already written (`on`: an entry, an item, or
  the goal's own id for "I did it"), and then it has "Delete".
- **What is written in a goal is changed only in its sheet.** So "Recover" of one of them opens the goal, on its second page if it is there.
- **The two parts of a list are the ones there were as it opened** (`GoalList.tsx`): what is pressed never moves.

## Making one

- **`make/form.ts` is what was typed, as it was typed,** and `madeOf` the goal it says, on the planner the Repository saves with: what may be
  saved is never decided here, only what can't be read and what nobody has chosen. A new problem needs its field, its step (`stepOf`) and
  its place on screen (`ORDER`).
- **An idea** (`make/ideas.ts`) has its kind, its icon and its tag, and never a number or a unit.
- **The card to try is the real one, on a real session** (`make/trial.ts`): each press runs the Repository's own plan on made-up progress
  (`goals/sample.ts`), and nothing is stored, said or asked. A new write of the session is added there too.
- **The fields of a step are of their own** (`make/fields.tsx`, `make/ListFields.tsx`, `make/DateStep.tsx`), because the card that edits asks
  them too.
- The frame, its steps and their problems are the metric creator's (`editor/CreatorFrame.tsx`, `editor/steps.ts`), and every tag is a page
  of the same dialog.

## Changing one, and its end

- **What each goal offers is `goals/acts.ts`**, and what it does, `edit/acts.ts`: a new one goes in both, and its words in
  `goalEdit.act`. Whatever a menu does waits first for what was pressed on the card to be written.
- **More time and doing it again** (`edit/MoreTime.tsx`, `edit/GoalAgain.tsx`) ask the Repository's own planners before saving, as every form of a
  goal does. Doing it again is `madeOf` with `again`, on `formAgain`.
- **One dialog is open for a goal at a time** (`edit/open.ts`), and the open goal closes before it. `closeGoal()` ends once the browser went
  back, so wait for it before opening anything.
- **The card that edits is the creator's form, filled in** (`formOf` of `make/form.ts`): an opened and untouched one must change nothing,
  which `edit/form.test.ts` checks on goals made up by the hundred.
- **A change is said in one place** (`edit/changeSay.ts`), for the card and for the History.
- After any change, `showGoalCard()` of `showCard.ts` brings the goal into view, with the focus on it.
