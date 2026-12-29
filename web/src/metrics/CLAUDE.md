# metrics/: what a metric says, with no DOM

Every view reads a metric through here (ADR 0015): its definition and what is in force on a day (`defs.ts`), what a day
says (`reading.ts`), how its goal did (`goals.ts`, `slips.ts`, `streaks.ts`, `total.ts`) and the ring (`ring.ts`). The
rules of each are in its first comment, and the spec behind them is `docs/specs/metric-creator.md`.

What the ring says and how it is worked out: `docs/specs/design/ring.md`. A range judged in Stats: `docs/specs/design/judging.md`. **A number
that the app chooses for everyone** has one named place in the code and its line in `docs/specs/app-numbers.md`; a new one needs the
user's word.

## What must stay true

- **Pure:** no DOM, no store, no I/O. A definition and its days come in, and numbers and states go out.
- **`readDays` never throws.** A value that can't be read is logged, marked `unreadable` and never counted.
- **`validate.ts` is the one check of a definition** (the spec's "Checks before saving"). The import, `checkModel`, the
  editor and later sync all use it. Each problem names its field and its row, and has a `code`, the key of its words on the
  page (`issue.*` in both locales): a new problem needs its code and both words.
- **A paused day** (`paused`), logged or not: a value logged then counts in averages and toward its period, while a daily
  goal, a streak, "every N days" and the records' runs leave the day out. A "none at all" slip on it still counts.
- **What is counted with a goal** is only what was judged in the unit of the goal at the range's end, since it last changed
  (`inGoalUnit`): days and weeks are never added together.
- **Ratings of two ranges are compared by percentage** (`scale.ts`); the stored value never changes.
- **What a day with nothing logged is, is one question** over two columns, `required` and `when_blank` (`blank.ts`, ADR
  0023). Read them together, never one alone.

## Who may read what

- **The ring is a hint.** It reads the judgements, and no streak, record or result ever reads the ring. Its own numbers are
  in `RING`.
- **`total.ts` is for Stats alone** (ADR 0022, 0024): a month or longer judged by its total, and two picked dates by the
  share of the goal of that many days. Streaks and records never read it. Its own numbers are in `TOTAL`.
- **How far a level stands from the first one is one rule** (`levels.ts`, to the power of 1.3) for the Log's tiles, its small
  drawings and Stats. So is whether the first level means "nothing".
- **How a rating or a typed amount is answered is presentation** (`control.ts`, ADR 0021): the maker's choice, `log_control`,
  or the automatic one: for a rating, buttons up to 7 values, a bar up to 41, else a number; for a typed amount, always the
  number. Changing it is never a new version.

## Tests

- Build a definition with `testing/metric.ts`. For a rule that has to hold for every goal use `testing/goals.ts`: its rows
  are made there and kept by the validator, never by the creator's form, so a goal the form lost isn't lost here too.
- `testing/extremes.ts` is a profile at the limits of what the app allows, and the parts page draws a row for each.
- `total.test.ts` and `ring.goals.test.ts` go through every goal on random days, so they are the slowest files.
