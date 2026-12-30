# editor/ and templates/: making, changing and ending a metric

`open.ts` says what is open and `EditorHost.tsx` draws it, one thing at a time: the creator, the card that edits, History,
and the sheets and questions. How a metric works is in `docs/specs/metric-creator.md`: read there the section of what you
change ("Goals", "When nothing is logged", "Changing a metric", "Checks before saving"), not all of it.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/creator.md`.

## One form

- **The creator and the card that edits share the form and its screens** (`form.ts`, `useMetricForm.ts`, `made.ts`), so a field
  is changed once and shows in both.
- **What a year goal shares with a metric:** the dialog of a form (`FormFrame.tsx`), the card that edits with its lines (`CardFrame.tsx`,
  and `parts.ts`, which parts were touched), and the sheet of a History (`HistorySheet.tsx`). They draw the words they are given; a goal's
  are in `timeline/goals/edit/`.
- **What has steps has one frame** (`CreatorFrame.tsx`, on `useSteps` of `steps.ts`): a metric's creator and a year goal's. What a step opens
  to choose from is a page of the same dialog (`over`), never a dialog over it.
- **The form keeps what it doesn't show.** A template's or the metric's own answer (`answerFrom`) goes into the draft as it
  was, while the answer keeps its kind. A new field that no screen shows has to survive this too.
- **Each box remembers what was typed for each thing it can mean** (`Memory` in `goalForm.ts`): 8 h a week never becomes 8 h
  a day.
- **`preview.ts` runs the repository's own planner on the draft**, so what the editor says is what the save does, and every
  issue shows at its field. Don't check in the editor what the validator checks. Its own checks are only a number
  that isn't one or is missing (`numbers.ts`), and an amount's step that doesn't fit its decimals (`stepProblems`).
- **No sentence ever says that a logged value changes**, because none does. `effects.ts` has a sentence for each thing an edit
  does, with counts from the log, under its field and again under "Before saving".

## The goal

- **A card, a way of counting and a sentence are the model's seven kinds, both ways** (`goalForm.ts`). A goal no card can say,
  only from a file, stays as it came (`unsaid`) until a card is chosen.
- **`goalForm.test.ts` makes again every goal the creator of session 3a could make** (`testing/goals-session-3a.json`), and
  `GoalScreen.test.tsx` each shape of them by pressing. A goal the form can't make any more fails there.
- **"How it will look on your Log" is on a made-up day** (`goalLook.ts`, `onMadeUpDay`), never on the user's days, but with the
  Log's own ring and line.
- `goalPreview.ts` judges the past again with a goal set since the start, or levels ranked again. It takes the days through
  `metricRows`' own source, never from the store's kept judgements, which belong to the metric as stored.

## A day with nothing logged

`BlankDayCard.tsx` is one group of choices, and its start follows the answer and the goal until the user picks one
(`blankPicked`). Its words are in `blankWords.ts`, the same in History, in what an edit does and on the screen.

## Menus, and what is asked

- **`choices.ts` decides what a metric's menu and a category's offer**, wherever they open. In Settings they have no day to skip,
  and have Move up and Move down. "New metric here" wins over a template's group.
- **What a message can undo isn't asked first:** archive, pause and restore are done at once, with Undo (`lifecycle.ts`,
  `pause.ts`). Deleting something logged is the one question of ADR 0025 (`DeleteDialog.tsx`): what goes, "Archive instead",
  the export, and the name typed. With nothing ever logged it is done at once too.
- History, Archive and Delete are also at the end of the card that edits: an action is never only in a "⋯".
- A category's sheet and a list's (`settings/ListSheet.tsx`) share `useFormSheet.ts`.
- **History's Undo** first says on a second page of the same sheet what it will do, from `planUndo` and an edit's own sentences,
  or why it can't. The user's own text is kept apart and marked (`Words.tsx`).
- **What most never need is in a `Fold.tsx`**, which opens by itself on a mistake and then stays open.
- After a save, `log/showCard.ts` waits for the row to be drawn and focuses its control.

## templates/

- **A template never sets a goal**, isn't required, and gives no advice in its words. Its words are in the locales
  (`templates.<key>.*`, `templates.group.*`), and its unit is the user's own from the day the metric is made.
- **A metric follows its template's words while they read as them in the page's language** (`followsTemplate`); changed to the
  user's own, they stop.
- **`names.ts` reads both locales itself**, not through `t()`: the repository accepts a delete's typed name in either language
  (`namesOf`), and `asShown` gives the page's.
- **The search looks in both languages**, accents aside. What is already the user's comes first, so a second one isn't made by
  mistake (`choose.ts`).
- **A template's group finds its category** by its key, else by its name in either language, else it is made with the metric, with
  the key and no name.
