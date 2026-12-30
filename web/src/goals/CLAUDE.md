# goals/: what a year goal says, with no DOM

A year goal is something to reach by a day the user chooses, apart from the metrics. Its rules, all of them, are in
`docs/specs/year-goals.md`, and why the data is as it is in ADR 0026 and 0027. A metric's own goals are in `metrics/`, and nothing here
reads a metric.

| What it says                                                                  | Where                                                           |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Everything of a goal on a day, and what a change would do to it before saving | `reading.ts` (`readYearGoal`, `effectOf`)                       |
| Its group, the day it was reached, and the order of each group                | `groups.ts`                                                     |
| How far it is, and what each month added                                      | `progress.ts`                                                   |
| Month by month or year by year, and the way of a value, to draw               | `months.ts`                                                     |
| Whether it is going well                                                      | `pace.ts`, on the parts of `term.ts`                            |
| How it is going, as one state for the page to say                             | `state.ts` (`stateOf`)                                          |
| What it takes from today: left, each month or week, how long                  | `ahead.ts`                                                      |
| What a card draws: pieces, a bar, a way or dots                               | `drawing.ts` (`drawingOf`)                                      |
| When it asks to be checked, and which goals wait                              | `reminders.ts`                                                  |
| The sums, values and ticks under all of them                                  | `done.ts`                                                       |
| The order a checklist's items are shown in, the only one                      | `order.ts` (`inAlphabet`)                                       |
| Which entries a lower total takes back                                        | `total.ts` (`takenBack`)                                        |
| How a goal is written in: its button, its days, − and +, the usual amounts    | `box.ts`                                                        |
| What can be done with a goal, wherever its menu opens                         | `acts.ts`                                                       |
| How far its number can come down, or up, as it is changed                     | `least.ts` (`leastTarget`)                                      |
| What a checklist shows on its card, and its two parts                         | `items.ts`                                                      |
| What is offered as one is made: the last days, the tags                       | `making.ts`                                                     |
| A goal not saved yet with made-up progress, for its card to be tried          | `sample.ts` (`sampleOf`)                                        |
| The app's numbers for every goal                                              | `numbers.ts`, each with its line in `docs/specs/app-numbers.md` |

## What must stay true

- **Pure:** no DOM, no store, no I/O, and no clock: "today" always comes in, under the user's day start.
- **What a goal is, is worked out from its rows and never stored:** progress, reached and since when, the pace. Only `done_on` and
  `abandoned_on` are stored, because only the user knows them.
- **Numbers are added and compared as whole numbers** of the goal's smallest unit (`toUnits`), and shares by multiplying across, with
  BigInt (`pace.ts`): no result is ever decided by a rounding. Never compare a share worked out by dividing.
- **Only what is live and within the term counts,** and nothing throws: two devices can together leave an entry outside it.
- **No name, unit or number of an example is in the code.** And no goal is ever called failed.
- **`validate.ts` is the one check** of a goal with its entries and items, for the page, `checkModel`, the import and later sync. A new
  problem needs its code and both words (`issue.*`). It has no "today": what may still change is the repository's to say.
- **A time is a whole number of its smallest unit** ('ms' in seconds, 'hm' in minutes). A metric's 'hm' is a number of hours.

## Tests

- `testing/yearGoals.ts` says a goal in a line (`yearGoal`), and makes them up by the thousand from a seed (`randomYearGoal`): all of
  them are goals the validator accepts.
- What may change in a goal is the repository's (`repository/yearGoals.ts`), and so are its tests: `repository/yearGoalChanges.test.ts`
  runs the planners alone, on `goalWorld`.
- `plain.test.ts` works out the group, the day and the pace a second time, in the plainest way, and compares. A change of a rule is
  written there too, never copied from the code.
