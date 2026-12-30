# The app's own numbers

The same for everyone, each in one named place in the code. Everything else belongs to the user. **A new one needs the user's
word.** The steps between brackets are of the Redesign ([`docs/archive/redesign.md`](../archive/redesign.md)).

| Number | What it decides |
| --- | --- |
| Half of the pace | “Far behind” in the ring |
| Half of what was asked, or a limit passed by half | Red in Stats |
| A second slip within 7 days, or a third within 30 | The end of a “none at all” streak, unless the goal is strict |
| 4:00 | When a day starts, unless a setting says otherwise |
| Up to 7 values | A rating starts with buttons |
| 8 to 41 values | A rating starts with the bar |
| 1, 7, 30, 90 and 365 days | The marks of a “none at all” ring |
| Half of N | “Far behind” for a goal of every N days |
| Half over | “Far behind” for an average over its limit |
| 4 values from the last 30 days, once 3 differ | Quick values of an amount |
| 4 days | The first average line on a chart |
| 7 days | The small drawings of a metric without a goal |
| Up to 2 metrics | The Log stays one column on a laptop, and nothing folds by itself |
| A weekday logged twice | “By weekday” shows in Stats (the page's own rule before the redesign) |
| 10 days | The main chart draws the 7-day average over the days (the page's own rule before the redesign) |
| Up to three months, up to a year, longer | The main chart starts with days, with weeks or with months. In place of the 45 and 200 days it had, which now only the cards use |
| Over 45 days, over 200 days | A card's small drawing goes by week, or by month (the page's own rule before the redesign) |
| Six months | The longest range a phone draws day by day |
| 90 days | The scale of the small drawings on the Log |
| 5 days with nothing logged | A month is “incomplete” in Months at a glance |
| 3 days | The waves of a month are smoothed three by three, and a month with fewer days logged is flat |
| 0.20 and 0.62 | Where the pale part of an amount's colours ends, and where the strong part starts |
| 3 px, 2 px | The narrowest capsule, and the lowest one, so a very small amount is never taken for a 0 |
| A quarter of the cell | The lowest month of a metric that keeps its last value |
| 6 of a weekday | Fewer is “too few to trust yet” in By weekday |
| 3.5 and 2.6 standard errors | “A clear habit” and “probably a habit”. With 23 metrics there are 161 weekdays to compare, so a looser mark finds habits in random days |
| Up to 5 | “Your clearest weekday habits” |
| 3 points | A weekday closer than this to any other day is “as on any day” |
| A fifth of the days | Each group along the “Average” line of a pair |
| About 4 days | The smallest of those groups, so a pair with few days has fewer of them. Under 7 days a group is pale and says “too few to trust yet”, as a pair needs 7 |
| 1.3 | How a level between the first and the last fills its circle: its place, to this power (S3a.5) |
| 42% | The palest tone of a column of levels (S3a.7b) |
| 7 days | A whole column of levels in 6 months (S3a.7b) |
| 46% | How strong the shape of each day is under an average (S3a.9) |
| The nearest whole day, a half goes up | What two picked dates ask for, in days (S3a.10a) |
| 3 | The events in view in “From an event”, before “More” (S3b.5) |
| 8 | The icons in view in the creator, before all of them are opened (S3b.9a) |
| 3 | The metrics of a month in numbers, before it is opened (S3b.10) |
| 1 to 100 | The items of a year goal's checklist (Y1.1) |
| 3 months | A year goal's term up to this long is judged by weeks, and a longer one by months (Y1.2) |
| 7 days | How long after a part of its term ends a year goal is judged by it (Y1.2) |
| Twice the pace | “Far behind” in a year goal: what is left needs this from now on (Y1.2) |
| 5 | The items in view on the card of a year goal's checklist (Y2) |
| Up to 16 | The pieces of a year goal's drawing. Past it, or with decimals or a time, a bar (Y2) |
| Up to 100 | The largest number of a sum with “+1”; past it, “Add” (Y2) |
| 3 | The reached goals in view, before “See all” (Y2) |
| 10 | The entries in view in a goal, before “See all” (Y2) |
| 4 | The tags offered as a goal is made (Y2) |
| 3 and 6 months, and the end of the year | The last days offered as a goal is made. The end of the next year once this one's is nearer than 3 months (Y2) |
| 1 and 3 months, and the end of the year | The new last days offered for a goal that is out of time, from today (Y2) |
| 3 and 2 decimals | Those of a year goal's value and of its average while the user chooses none, so what is written later fits (Y2) |
| 4 amounts, once 3 differ | The usual amounts of a sum, from everything written in it: a goal is written in too seldom for 30 days (Y2) |
| 1; 0.1; 1 second or 1 minute | What − and + move as a goal is written in: a sum, also with decimals, and a value or an average while every number in use is whole (the start, the one wanted and all that was written); a value or an average once one of them has decimals; a time. A sum whose number is below 1 moves by the least it can hold (Y2) |
| 400 ms | How long the celebration waits after the last “+1”, so that every press counts (Y2) |
| 70 pieces, 1.9 seconds | The confetti (Y2) |
| 7 days, and the same day of the next month | “A week” and “A month” of a pause: the day it comes back. Its last day is the one before (S3b.12) |

The 45 and 200 days of the cards also choose how an amount starts in the main chart over two picked dates, and up to
7 values also means groups side by side for a rating in a pair.

## Where “So far” has no line

The line of a goal is drawn only where it always agrees with the app's judgement. It can't for:

- “stay between”, “none at all” and “every N days”;
- a goal that counts days, on an amount: the chart adds the amount, the goal counts days;
- an amount asked for only on set weekdays: the app averages those days, and the chart adds them all;
- a goal by year seen in a month, or by month in a year with a broken month;
- a range where the goal changed kind, or the metric its way of measuring;
- **a single month or year** where line and verdict really differ. Example: every week was met, but the month's own days
  add up to less than four weeks. The app says “met”, and the words say that every week was.

A value logged on a paused day doesn't remove the line by itself.
