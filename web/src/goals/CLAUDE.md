# goals/: what a year goal says, with no DOM

A year goal is something to reach by a day the user chooses, apart from the metrics. Its rules, all of them, are in
`docs/specs/year-goals.md`, and why the data is as it is in ADR 0026. A metric's own goals are in `metrics/`, and nothing here
reads a metric.

## What must stay true

- **Pure:** no DOM, no store, no I/O, and no clock: "today" always comes in, under the user's day start.
- **What a goal is, is worked out from its rows and never stored:** progress, reached and since when, the pace. Only `done_on` and
  `abandoned_on` are stored, because only the user knows them.
- **No name, unit or number of an example is in the code.** And no goal is ever called failed.
- **`validate.ts` is the one check** of a goal with its entries and items, for the page, `checkModel`, the import and later sync. A new
  problem needs its code and both words (`issue.*`). It has no "today": what may still change is the repository's to say.
- **A time is a whole number of its smallest unit** ('ms' in seconds, 'hm' in minutes). A metric's 'hm' is a number of hours.

## Tests

- `testing/yearGoals.ts` says a goal in a line (`yearGoal`), and makes them up by the thousand from a seed (`randomYearGoal`): all of
  them are goals the validator accepts.
