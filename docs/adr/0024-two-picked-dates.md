# 0024. Two picked dates count every day in them

- **Status:** Accepted
- **Date:** 2026-12-27
- **Extends** [0022](0022-a-month-judged-by-its-total.md): how a calendar month, or a range with a name, is judged
  doesn't change.
- The design is "Two picked dates" in [`docs/specs/design/judging.md`](../specs/design/judging.md).

## Context

ADR 0022 judges a month by the whole weeks that fit in it, because everybody's month is one of a few lengths and a
month missed by someone who met every week would be wrong. Two dates picked by hand have any length. There the same rule
reads badly: over 18 days with 23.5 hours of study and a goal of 5 hours a week, Stats said "23.5 of 10 h", as if four
days asked for nothing. Under 28 days it was worse: it said how many weeks were met and nothing of what those days added
up to. And two dates inside a month still running showed the progress of the whole month, with days outside them.

## Decision

We will work out the goal **for the number of days picked**, once they are more than a week.

- **Everything in them adds up,** and the goal asks each day that counts for its share of its own week, month or year:
  5 h a week over 18 days is 5 × 18 ÷ 7. A day that doesn't count (before the metric began, paused, skipped, or required
  and never answered) asks for nothing. Today asks for nothing yet, but for a limit.
- **A goal that changed inside** asks each part of the days with its own number, added up first and rounded once.
- **A number of days is rounded to the nearest whole one,** a half up. When that is 0, no number is asked: the goal's own
  weeks, months or years decide, and one that the dates only touch in part is met or not judged, never missed.
- **What the page says is asked is what decides.** Both numbers are rounded as they are shown, then compared.
- **Every day, set weekdays and averages** ask what they did. "Stay between", "every N days" and "none at all" don't add
  up, and are read as in any other range.
- **The two fair rules of ADR 0022 stay, and win over the sum.** Whoever met every period of the goal that the dates touch
  is never told they missed, and with no finished period missed they are never amber or red.
- **The same days never have two answers.** Two dates that are a whole calendar month, three or six of them or a year, or
  the days that one of those ranges or All shows, are read as that range. Up to 7 days nothing changes: each day and each
  week is judged alone.

## Consequences

- The number asked can be followed by anyone: goal × days ÷ 7. "23.5 of 12.9 h".
- One day more or less than a month changes the rule, not only the number: 1 to 31 October asks for 4 weeks, and 1 to 30
  October for 30 days, 4.3 weeks. Both are met by whoever met every week.
- Without the two rules, someone who does 3 days every single week would read "missed" in about one of every four choices
  of dates, because a week cut by the dates may keep its days on the other side. The words say when a rule decided.
- Nothing stored changes, and neither do streaks, records, the ring or the Log.
- It lives with the rule it extends, in `web/src/metrics/total.ts`, and its tests run every goal the creator can make
  over random dates.
