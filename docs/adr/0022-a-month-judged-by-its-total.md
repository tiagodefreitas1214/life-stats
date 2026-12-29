# 0022. In Stats, a month or longer is judged by its total

- **Status:** Accepted
- **Date:** 2026-12-25
- **Extends** [0015](0015-goals-defaults-and-schema-version-2.md): how a goal's own period is judged doesn't change.
- The design is "A period that is over, in Stats" in
  [`docs/specs/design/judging.md`](../specs/design/judging.md).

## Context

Stats says how a goal went over whatever days are picked. Until now it counted the goal's own periods that the range
touches and gave a ✓ when at least half of them were met. That was the rule in `README.md` ("How the numbers work") and
in `goalSummary`; `metric-creator.md` only says which periods count, and in which unit.

Over a month this reads wrong in both directions. With "3 days a week", a month of 6, 6, 0 and 0 days has the 12 days
that the goal adds up to, and it was called missed. A month with 3, 3, 0 and 1 days has 7 of 12, and it was called met.
And a card that says "goal met" beside a figure that is clearly short is hard to believe.

The simple fix, scaling the goal to the length of the range, has a trap: a month has 4.3 weeks, so whoever does exactly
3 days every week would miss a month that asks for 13.

## Decision

We will read a goal in Stats in **two views**, picked by the length of the range alone.

- **Close up** (up to a week, or a part of a month): each day and each week is judged alone, as `metrics/goals.ts` does
  today. No other day or week makes up for it. Several periods are the goal met when at least half were, as before.
- **From far away** (a calendar month, its days so far, or 28 days or more): by its total, however it was spread.

**What it asks** is the goal times the whole periods that fit in the days asked for: 4 weeks in every month, from 28 to
31 days. For a limit the weeks are rounded up, so a month of 29 days or more allows 5. A goal by month or year adds up
its whole, unbroken months or years. A goal for each day compares the average with the goal, or, for a yes or no and for
levels, the days met with the days asked. An average compares averages, a rating by its place in its range.

**What it reached** is what the days inside the range add up to. Days before the metric began, paused, skipped, or
required and never answered ask for nothing.

| Result | Sign |
| --- | --- |
| It reaches the ideal | ★ |
| It reaches the goal, or stays under the limit | ✓ |
| Below the goal, or over the limit | ↓ amber |
| Half of the goal or less, or the limit passed by half or more | ⇊ red |

**Two rules always hold:**

1. If every period of the goal that touches the range was met, the range is met.
2. While no finished period was missed, the range is never amber or red. It is met, or not judged yet.

**A range inside one period still running** (a goal by month in this month) keeps showing its progress, and says it was
missed as soon as that is certain. "Stay between", "every N days" and "none at all" don't add up: they keep counting
their periods, their times and their slips, and are amber at most.

It is only how Stats reads a range. No row changes, and streaks, records, the ring and the Log read only the judgement
of each period.

## Consequences

- The verdict matches the figure on the card, and the text gives both: "12 of 12 days · goal met in 3 of 4 weeks".
- Someone who keeps the same days every week never misses a month that they met week by week, whatever its length.
- A month of 31 days asks for four weeks, slightly less than its share, and allows five for a limit, slightly
  more. We prefer that to a month missed by someone who met every week.
- The same days can be judged differently from far and from close: four weeks of 6, 6, 0 and 0 days are a month met and
  two weeks missed. That is the intent, and the text shows both numbers.
- Results of past months change on the page without any new data. The user's log isn't in this version yet, so nobody
  sees a number change under them.
- The rule lives in one module without DOM, `web/src/metrics/total.ts`, with its two numbers. Its tests cover every
  goal the creator can make, and months of 28 to 31 days from each weekday.
