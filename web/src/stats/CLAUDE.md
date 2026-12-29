# stats/, records/ and stats.ts: the numbers of a range

`StatsView.tsx` has the range, the main chart, the cards with their records behind, Months at a glance, and the last two
parts (`Patterns.tsx`: By weekday, and `correlations/`). The rules have no DOM; `charts/` draws what they plan.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/stats.md`, `docs/specs/design/charts.md`, `docs/specs/design/stats-cards.md`, `docs/specs/design/stats-patterns.md`, `docs/specs/design/judging.md` (whether a goal
was met).

## One number, one place

- **The card, the main chart and the Timeline's months always say the same number.** `headline.ts` has it for a card and the
  chart, `goalSummary` in `stats.ts` how the goal did, `cards.ts` the change against the period before. Add a new place by
  reading from these, never by adding up again.
- **A metric is shown as it is measured at the range's end** (`Shown`), its ratings on today's range. Only the days measured
  alike count, so an average never mixes two units.
- **A month or longer is judged by its total** (`metrics/total.ts`, ADR 0022), a week by its own periods, and two picked dates by
  the share of the goal of that many days (ADR 0024).
- **A card's ring is closed exactly when the goal was met** (`cardRing.ts`). While the range lies inside one period of the
  goal it is the Log's own ring; while that period still runs, `GoalHow.tsx` has the Log's own word too.
- **A goal's line is drawn only where it can't say something else than the app** (`amounts.ts`). When the goal was met is said
  only beside "So far".
- **`apart.ts` gives the decimals that tell a number from the goal it doesn't meet.** Every place that writes a number beside its
  goal uses it: 2.03 cups never read as "2" under a limit of 2.
- **The first level is left out where it means "nothing"** (`columns.ts`, from `metrics/levels.ts`).

## Ranges

- **`range.ts`** has the days of each range, never before the data starts or after today, and the period it is compared with. The
  arrows follow the calendar.
- **A year is January to December** (`isYear`): all time too, while it lies in one. An old address with 12 months opens it
  (`yearOfTwelve`).
- **Two picked dates are never swapped**, and nothing changes until "See N days" (`twoDates.ts`).
- **`place.ts` is what Stats is on, kept in the address.** A deleted metric has to leave it (`forgetChartMetric`). `openMonthOf`
  opens a day's month from the Timeline.
- **Months at a glance shows one calendar year whatever the range is**, and By weekday and How your metrics move together keep a
  range of their own.

## Speed: 200 metrics and five years

- **`dayValues` are read once per range.** Don't read a metric's days inside a loop over days, weeks or cells.
- **What is out of view isn't drawn:** a card has `content-visibility`, a row of the months is worked out as it comes near
  (`components/useNear.ts`), records are drawn once a card is turned (`CardRecords.tsx`), and `Patterns.tsx` works after the
  rest shows.
- **So the height of a card is a guess until it is seen.** A jump to a place goes through `scrollToView` in `util.ts`, which goes the
  rest of the way once the page stops, unless the user touched anything meanwhile, and once there never takes back a scroll.
- **`StatsView.tsx` keeps everything under the main chart while only its metric or grouping changes** (`Basis`).
- Measure with `npm run perf` before and after a change meant to make it faster (`docs/dev-setup.md`).

## Cards

- **Nothing on a card makes it taller:** not a drawing, which takes the room there is (`charts/useRoom.ts`), nor its records. A year
  of a yes or no is six columns or four, whichever makes its circles larger (`charts/YearCard.tsx`).
- **Each mark is one hue, stronger with more, with a step at the goal** (`tones.ts`).
- **A card's label under the mouse is `label.ts`'s**, worked out only for the place that is pointed at.

## The "i" (`explain.ts`, `InfoButton.tsx`)

- It says how to read **what is drawn there now**, never the user's days. Nothing is said of what isn't drawn.
- Its words are in the locales, **the same as in `docs/specs/design/session-3/explanations.md`, word for word**: `explain.test.ts`
  compares them. A new drawing needs its sentence in both, and its example in `ExplainExample.tsx`. Those of a pair are in
  `correlations/explain.ts`.
- A part with too few days is one line that says what it needs (`NeedsMore.tsx`).

## By weekday (`weekdays.ts`)

What counts as "it" is one rule per metric. "A clear habit" starts at 3.5 standard errors and "probably" at 2.6: with 23 metrics
there are 161 weekdays to compare, and a looser mark finds habits in random days.

## records/

- No view of its own: `rows.ts` gives each metric's rows from its readings and judgements, in words, and which of them a small
  card shows (`backRows`); `calc.ts` has a series' numbers, and its first comment the rules they share.
- **Records read the judgements, never a range's total nor the ring.** A test pins every metric's records on the demo
  (`records/__snapshots__`): a change there has to be meant.
