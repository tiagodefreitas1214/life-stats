# The ring: how it is worked out

What a ring says, its signs and its colours are in [`design.md`](../design.md), "The ring: how a goal is going". This is how
each one is worked out (`metrics/ring.ts`) and drawn (`components/Ring.tsx`). How a range is judged in Stats, once its days
are over, is in [`judging.md`](judging.md). Every number, name and unit here is an example.

## How it is worked out

- **Fill** = what you have ÷ the goal.
- **Even pace** = the goal × finished days ÷ days in the period. Today isn’t finished, so it never makes you late.
- **A number of days is rounded down.** With “3 days a week”, one day is enough until Friday, and two from Saturday.
- **Paused and skipped days** ask for nothing, so they lower the pace.
- **A goal over a month or a year** works the same way, with the days of that month or year.
- **It never changes a result.** Streaks, records, the daily score and badges use only the final judgement the code already makes.

Example: 5 h of study a week, with an ideal of 8 h.

| Day | Logged so far | Even pace | Ring | State |
| --- | --- | --- | --- | --- |
| Monday | 1 h | 0 h | 20% | ↑ Going well |
| Wednesday | 1 h | 1.4 h | 20% | ↓ Behind |
| Thursday | 1 h | 2.1 h | 20% | ⇊ Far behind |
| Friday | 3 h | 2.9 h | 60% | ↑ Going well |
| Saturday | 5.5 h | 3.6 h | full | ✓ Goal met |
| Sunday | 8 h | 4.3 h | full, and the second ring | ★ Ideal |

## One rule for each kind of goal

| Goal | What the ring shows | When it is behind |
| --- | --- | --- |
| Total: 20 km a week | The total ÷ the goal | Below the even pace |
| Number of days: gym 3 days a week | Days done ÷ days asked | See “The state of a goal that counts days” |
| Average: 2.5 L a day, each week | It grows with each day logged, and closes when the week ends with the goal met | The average of the finished days is below the goal. Today counts only when it helps |
| Reach, every day: 1 h outdoors | A ring in parts, one for each day asked this week | Never: each part shows how its own day went |
| Stay under: at most 14 coffees a week | It empties and shows what is left | More used than the even pace allows, today included. See “The state of a limit” |
| Stay between: 70 to 75 kg | A needle over a green zone | The last value is outside the zone. Behind at most, never far behind |
| None at all | Days since the last time, towards 1, 7, 30, 90 and 365 days | Never. After a slip it starts again, with no red |
| Every N days | It fills towards the next time | The day has passed. Far behind once it is late by more than half of N |

A ring that empties avoids a trap: a full ring on “at most 3 h” would look like a success. Over the limit, an average is Behind while it can still come back, Far behind when it is over by half or more, and Not reached, in grey, once it can’t come back. A total that passes its limit is Not reached at once.

**How an average fills.** One to reach: the days counted ÷ the days of the period, times how close the average is to the goal. One with a limit empties like a budget: (the limit − the metric’s lowest value) for each day of the period, and each day uses its own value less that lowest one, so a rating from −5 to 5 is never read by its raw number. A finished day with nothing logged takes its share of the budget away. A budget of 0 is a full ring until something above the lowest value is logged.

**When an average can no longer be met:** when the best allowed value on every day left wouldn’t be enough. That is the highest value for a goal to reach (with none, it always can), and the lowest for a limit. An amount with no lowest value has 0, because the app refuses anything below it.

**An average is never “met” in the middle of a week,** because the next days can still change it. Until the week ends, it says “going well”, or “at the ideal so far”.

## The ring follows the period the user chose

| The user chose | The ring | It is complete |
| --- | --- | --- |
| A goal over a week, a month or a year: a total, an average, or a number of days | One ring for that period, filling towards the goal | At the user’s goal; the second ring closes at the user’s ideal |
| A goal for each day: every day, or set weekdays | A ring in parts, one for each day asked in this week | When every part is met; the second ring closes when every part reached the user’s ideal |
| Every N days, stay between, none at all | As in the table above | As in the table above |

**A ring in parts.** Each part shows its own day: green when that day met the goal, the ideal’s colour when it reached the ideal, grey when it was missed, and empty when it is still to come or has no answer. Today’s part fills as the day is logged. A paused, skipped or not-asked day has no part. The sign and the word are today’s, and the text adds the week: “1.2 of 2 L · 5 of 6 days”. Nothing is assumed about how many days are enough. On a day the goal doesn’t ask for, the text says “Not today” and there is no sign.

**“Some days are enough” is a goal the user can make:** a number of days, with an ideal. For example, at least 2 L on at least 4 days a week, ideal 7: the ring closes on the 4th day, and the second ring, with its star, on the 7th. Another user writes 1 and 3, or 5 and no ideal.

## The state of a goal that counts days

For “at least N of the P days of the period”, checked in this order. “Days left” includes today while it isn’t met.

1. **Goal met:** N days done.
2. **Not reached:** fewer days left than days missing.
3. **At the pace** (N × finished days ÷ P, rounded down): Going well. If every day left is needed, Behind, unless the goal is every day of the period.
4. **Below the pace:** Behind. If every day left is needed, Far behind.

An example, with 3 days a week:

| Day | Done | Days left | State |
| --- | --- | --- | --- |
| Tuesday | 0 | 6 | ↑ Going well |
| Thursday | 0 | 4 | ↓ Behind |
| Friday | 0 | 3 | ⇊ Far behind: it needs all three |
| Saturday | 0 | 2 | − Not reached |
| Sunday | 2 | 1 | ↓ Behind: it needs today |

## The state of a limit

The pace of a limit counts today, and for whole things (cups, days) it is rounded up, so using the only one allowed on Monday isn’t a warning.

- **Going well:** at the pace or below it. With nothing left, the text says “none left this week”.
- **Behind:** faster than the pace.
- **Far behind:** faster than the pace, with nothing left and days to go.
- **Not reached:** past the limit, in grey, with how much over and the sign `circle-exclamation-point`. An average over its limit that can still come back is only behind, and keeps its arrow.
- A limit of 0 has a full ring until something is logged.

## The first period, and any broken one

A week, month or year is broken when the metric began inside it, was paused in it, or changed how it is measured. The code already counts such a period only if the goal is met, and never as missed. The ring follows it: it fills, and closes in green if the goal is met. Until then it has the palette’s main colour and no sign, as a metric without a goal, because it isn’t judged: never amber, red or grey, and never “Going well” either. The text says when the first whole one starts: “first full week from 28 Dec”.

A goal for each day has no broken period, because a day is always whole: a limit passed on the first day is Not reached, in grey, with how much over. “Every N days” has the main colour and “Not done yet” until the first time it is done.

So a goal of any size made on a Saturday never opens with “Not reached”.

## The finer points

- **A week, month or year** shows as it stands today, or as it ended, whichever of its days is open on the Log. “Every N
  days”, “none at all” and “stay between” show the open day as it was.
- **A skipped day** lowers the pace of a goal to reach. It never makes a limit tighter: what was left is still left.
- **What is logged today stands,** for a yes or no, a rating and a level: a “no” on the last day needed is “Not reached”,
  as the judgement says. An amount can still grow until the day ends, so 1.2 of 2 L is on its way, never missed.
- **A daily limit** is met as soon as a value under it is logged today, as the app already judges it.
- **A required day nobody answered** leaves its finished period with no sign, in the main colour, because its answer
  could still change it. The same for “none at all” and a late “every N days”: the app never says “40 days without”
  over a day it knows nothing about.
- **A total or an average with a highest value a day** is “Not reached” as soon as the days left aren't enough, also
  from the first day: 100 a week with at most 10 a day.
- **“None at all”** closes its ring on each mark (1, 7, 30, 90 and 365 days) and then goes towards the next one. On the
  day of a slip its ring has no sign.
- **“Stay between” with an amount added in taps** starts each day at 0, so below the zone it is only on its way. Typed
  amounts and ratings are behind when they are outside.
- **A goal that changes unit inside a week** (from a week's total to each day) leaves that week with no sign, because
  nobody judges it. A pause already set for later in the week breaks it from now.

## How it is drawn

- **The icon stays in the middle** of every ring, “stay between” too: its needle is a short pointer across the arc. The
  numbers some pictures have inside the ring are in the row's text.
- **The signs** are the ones of the icon list: Goal met is `circle-check`, as in the rest of the app, and Not reached
  is `minus`. A limit that was passed has its own, `circle-exclamation-point`, and so has “none at all” after a slip, in Stats; far past
  the limit it is the same one, in red.
- **The ideal's ring** comes once the goal is met, and shows how far the ideal is. Before that it would be one more
  thing to read.
- **A limit opens from the top** as it is used, the other way round from a ring that fills. Past it, a thin grey ring.
- **A missed day of a daily goal** is grey and thinner, so its colour isn't the only difference from a day to come.
- **A ring never looks closed when it isn't:** it always leaves an opening. Behind or far behind with nothing done is a
  dot in its colour.
