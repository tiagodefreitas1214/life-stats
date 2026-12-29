# How a range is judged

For every place that says how a goal went over some days: the main chart, the cards, Months at a glance and the month's numbers
in the Timeline. It is worked out in `metrics/total.ts` and `goalSummary` (`stats.ts`), and the reasons are in
[ADR 0022](../../adr/0022-a-month-judged-by-its-total.md) and [ADR 0024](../../adr/0024-two-picked-dates.md). A goal still
running is the ring's: [`ring.md`](ring.md).

## A period that is over, in Stats

On the Log, a finished week that missed is grey. In Stats there are two views. Close up, each day and each week, from Monday to Sunday, is judged alone, and no other day or week makes up for it. From far away, a calendar month or anything longer is judged by its total, however it was spread. With 3 days a week, 12 days meet the month. Decided 24 Dec.

| How it ended | Sign and colour |
| --- | --- |
| Ideal | ★ the ideal’s colour |
| Goal met: it reached what the goal asked over the whole range | ✓ green |
| Not met, above half of the goal | ↓ amber |
| Not met, half of the goal or less | ⇊ red |

- **What it reached and what was asked:** only the days of the month itself count, from the 1st to the last. Totals and days add up. Averages, ratings, and amounts asked for each day compare their average with the goal. A yes or no, or a level, asked for each day compares the days met with the days asked, so 28 of 31 is amber. The ideal adds up in the same way.
- **A limit:** amber when it was passed, and red when it was passed by half or more. Its sign is `circle-exclamation-point` in both, with the words “past the limit” or “far past the limit”: an arrow down would say that it was too little.
- **“Stay between”, “none at all” and “every N days”** don’t add up, so they keep today’s rule in the code, and are amber at most.
- **The words** say how far it was, never that it was late: “below the goal”, “far below the goal”.
- **What a month asks from a goal by week:** the goal × the whole weeks that fit in its days, which is 4 for every month, from 28 to 31 days. For a limit the weeks are rounded up, 5 from 29 days on. So whoever keeps the same days every week, and meets every week, never misses the month. If every week that touches the month was met, the month is met too, whatever the sum says.
- **The text** gives the total first, then the periods: “12 of 12 days · goal met in 3 of 4 weeks”. A streak, a record and each week’s own result don’t change.
- **A first or broken period** asks for less: days before the metric began, paused or skipped don’t count. With less than one whole period left, the range isn’t judged. For a goal by month or year, only the days inside the whole months or years count.
- **While no finished period of the goal was missed, the range is never amber or red.** It is met when its total reaches the goal, or when every period was met. Otherwise it is “not judged yet”, or “not judged” once every period that touches it is over. Someone who meets every week, but on different days, would otherwise see a running month in amber.
- **That rule is only for a range that holds more than one period of the goal.** Inside one period still running, such as a goal by month in this month or a goal by year in this month, Stats shows the progress, as today, and says that it was missed as soon as that is certain. At most 10 a month with 15 on day 12 is over its limit now.
- **The month still running** is judged on its days so far, with the words “so far”. For a goal to reach, today counts only when it helps.
- **An amount asked for on set weekdays** is averaged only over the days asked for. A goal that changed kind or direction inside the range is judged from that change.
- **Required days never answered** aren’t asked for, and the text says how many there are. An average says how many days it comes from.
- **It is the same rule everywhere:** the cards, Months at a glance and the month’s numbers in the Timeline. A range of 8 to 27 days is judged close up, by its periods, unless it is two picked dates.

### Its finer points

- **Which ranges:** a calendar month, its days so far, or 28 days or more. The first week of a month is read as a week,
  because “This month” and “This week” can then be the same days. A first month, cut where the data starts, is a month.
- **A single day or week that wasn't reached is grey, “Not reached”,** as on the Log. Several of them, less than half
  met, are amber. So are the days and weeks of the main chart that were missed.
- **The words:** “Below the goal” and “Far below the goal”; for a limit, “Past the limit” and “Far past the limit”; for
  “stay between”, “every N days” and “none at all”, “Goal not met”.
- **A limit of 0 is amber at most.** There is no half of nothing, and one day over shouldn't be red.
- **Every period at its ideal** makes the range ideal too, as every period met makes it met.
- **A goal by month over several months** says how many it adds up: “105 of 100 km in 2 whole months”. The month still
  running is left out of that total.
- **A day that nobody was asked about** is said once: “2 days never answered”.
- **The days of a yes or no asked for each day** are the total, so they aren't said again as periods.
- **Too short to judge** (a metric that began 5 days before the month ended): “Not judged”, with no colour.

- **A slip says how many, with “!”.** The words of a “none at all” goal on a card are its own number: “! 2 slips”. The line
  above keeps the days since the last one and the best run. A range that is over says “2 slips” and “! Goal not met”.
- **“Stay between” that wasn't met has “−”,** with “Goal not met”: several weeks can miss it on both sides. “Every N days”
  keeps “↓”, because there something is missing.

- **The sign of a passed limit** (`circle-exclamation-point`) is the same when it is far past, in red. Only an
  average over its limit stays “In progress” until its period ends, because it can still come back.

### A number never reads as the goal when the result is the other one

- **The number and what it is compared with get the same decimals:** “2.03 of 2”, “4.96 of 5 h”. A time has none, so it goes
  to the whole minute on its own side of the goal: 8 h 00 min is never said of a night that fell short of 8 h.
- **A number that already said something else isn't touched.** Only the ones that would read as the goal change.

## Two picked dates

Decided 26 Dec, in [ADR 0024](../../adr/0024-two-picked-dates.md). Before, only the whole weeks inside counted, so 18 days with 23.5 h read “23.5 of 10 h”.

- **They add up every day in them,** and say the total and its average a day. Of the goal they say what was asked and the ideal for that many days, “18.5 of 12.9 h · ideal 20.6 h”, and not how many weeks were met: the dates cut them.
- **The goal is worked out for that many days.** n is the days that count: not those before the metric began, paused, skipped, or required and never answered. Today counts for a limit; for a goal to reach, what was done today adds and today asks for nothing.

| Goal | What it asks for in n days |
| --- | --- |
| A total or a limit, a week | goal × n ÷ 7 |
| The same, a month or a year | For each month or year touched, its share: goal × its days inside ÷ all its days, added up |
| A number of days a week, month or year | The same, rounded to the nearest whole day: 7.7 asks for 8, 7.4 for 7. A half goes up |
| Every day, or set weekdays | The real days in the calendar |
| An average | Unchanged |
| “Stay between”, every N days, “none at all” | As in any other range |

- The ideal is worked out the same way. A goal that changed inside is counted by parts, added up first and rounded once.
- **It is judged against the number shown.** What the page says is asked and what decides are the same number: with the metric’s own decimals and at least one, to the minute for a time, and whole from 1,000 on.
- **The two fair rules stay and win over the sum** ([ADR 0022](../../adr/0022-a-month-judged-by-its-total.md)): whoever met every period of the goal that the dates touch is never told they missed, and while no finished period was missed it is never amber or red. When a rule decides, the words say it: “every week was met”.
- **A goal of few days can round to 0.** Then no number is asked and its own periods decide. A period that the dates only touch in part is never “missed”: it is not judged, unless it was met.
- **The same days never have two answers.** Up to 7 days stay as they were. Two dates that are exactly a calendar month or year, or the days that 3 months, 6 months or All show, are read as that range.
- **“So far” has its line** there too, for the goals of the first two rows, only where it agrees with the verdict.

### Their finer points

- **Two dates that are another range are it in everything,** not only in the verdict: its drawings, its arrows, its name
  and its button in the bar. By the days it shows, so 1 to 27 December on 27 December is this month.
- **What is asked has the metric's decimals and at least one:** 12.9 h, 7.7 cups. What was reached is rounded the same way
  before comparing, and a number under the smallest one shown is no number, as with 0 days.
- **An average over two dates takes every day in them,** also for a goal by month, whose broken months were left out before.
- **A goal that changed kind or direction inside the dates is judged from that change,** as in any range.
- **A month still running that already passed its limit** isn't “past the limit” in two dates until it ends, by the second
  fair rule. In Month it is, as before.
- **An average, and a goal too small for a number,** still say how many weeks were met.
- **When a rule decides, it is said:** “every week was met”, “every week reached the ideal”, or “no week was missed” before
  “not judged yet”. The last one only when there is a week to say it of.
- **The average is always of a day** for two dates, also for a goal by week. A month keeps saying it by week.

![Two picked dates, and what each kind of goal asks for in 18 days](session-3/two-dates.jpg)
