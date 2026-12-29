# Stats: months, weekdays, and what moves together

The three parts under the cards of Stats.

## Months at a glance

- Months are calendar months, from the 1st to the last day. That is how the app already counts them.
- **The headings show only the month,** and the year is written once above the table: “Dec ’26” read as a day.
- **It shows one calendar year,** January to December, whatever range is picked above. Arrows go to other years with data. Months to come are empty and quiet, and the one still running says “so far”.
- **Each cell is that month’s average,** so months of different lengths compare: per day, or per week for a goal by week. A yes or no is its share of days, or its days a week for a goal by week; levels, the share of days above the first level. A goal by month shows the month’s total, which is what it asks. A goal by year shows its number with no colour, because a month isn’t judged by it. The card and the main chart give the same number for the same month.
- **It counts what was asked** (26 Dec). A yes or no, or levels, asked for on set weekdays says “6 of 13”, done out of asked, and “6/13” on a phone. Every N days says how many times: “2 times”. The rest keep their average.
- **With a goal:** the state’s own colour, strong and solid in light and in dark, with its sign and number, at 4.5:1. A star is the ideal, ✓ the goal, ↓ below it, ⇊ half of the goal or less, and `circle-exclamation-point` a limit that was passed. The rule is in [`judging.md`](judging.md). The label says what was reached and asked: “20.5 of 20 h in 4 whole weeks”.
- **Without a goal, the cell fills like water,** in the category’s colour. The height is the value in the metric’s own range: full at its highest, half in the middle, almost empty at its lowest. The surface is the shape of that month’s real days, smoothed three by three; with fewer than 3 days logged it is flat. The number is in its own strip below, never on the water. It never says better or worse.
  - A rating goes from its lowest to its highest value. A yes or no and levels: every day is full, and the surface is the share of the last 7 days.
  - An amount goes from 0 to its upper limit or, with none, to the highest point of the year. A metric that keeps its last value, such as weight, goes from its lowest to its highest of the year, starting at a quarter.
- **An incomplete month** has 5 days or more with nothing logged at all. Paused and skipped days, days before the first one and days to come don’t count. It keeps its colour and number, gets diagonal lines and a dashed edge, and its heading says how many: “9 empty days”.
- **Two groups,** with a goal and without, each in the user’s order, and a legend with the states and “incomplete”.
- **Every cell opens that month in the main chart,** and looks like it can be pressed.
- **On a phone** it scrolls inside its own box, the names stay in place, and it opens on the current month.

![A year of months: signs and colours with a goal, water without one, and an incomplete March](session-2/months-at-a-glance.jpg)

### Its finer points

- **One unit for a whole row,** the one its goal has at the end of the year, so its months compare. A month measured another
  way keeps its own figure, and its unit if it is another one.
- **“None at all” shows how many slips there were,** and one slip that the app forgives keeps its ✓.
- **Two decimals for an average, one for the rest,** as on the cards. From 100,000 on a number is shortened (“1.23m”), and the
  label has all of it.
- **The sign goes over the number** where there is no room beside it: on a phone, on a narrow window, and in any row with a
  long number, such as “3 h 25”.
- **The colour of the water** is the metric’s own when it has one, else its category’s, as in every chart.
- **It opens with the log’s second month.** Until then it is one line that says on which day. A month alone has nothing to be
  compared with.
- **The arrows are there only with more than one year of days.** The months before the first day and those to come are quiet
  boxes that can’t be pressed.
- **No headings by category:** the two groups are with a goal and without. Archived metrics keep their place and their mark.
- **The card’s “a week” starts on the first day of a month.** It needed 14 days, so a month on its third day would say “a
  day” on the card and “a week” in its cell. A goal for a day’s average, judged by week, says “a day” in both.
- **The label says how many whole weeks a goal by week was judged on,** and that a limit’s weeks are rounded up: “30 h, at most
  50 h in 5 weeks, rounded up”.
- **A row is worked out when it is about to be seen.** With 200 metrics a year is 2,400 cells.
- **An incomplete month in light** has white dashes on a cell with a goal, as in dark, and grey ones on the water.
- **Under the name of the metric, the goal's days:** “Mon, Wed, Fri” and “every 14 days”, in place of “of its days”.
- **“2 times” is for any answer with a goal every N days,** an amount or a rating too: the days that reached it. Its total or
  its average stays in the label. A day paused isn't one, as in the goal itself.
- **A month under another goal keeps its own number.** With a goal for each day before the set weekdays, that month says
  “13 of 30”; with none, its share of days.
- **Before any day asked for, a month still running has no number,** not “0 of 0”.

- **The legend** has the sign of a passed limit only with a limit among the goals.

## The range of the last two parts

**The last two parts keep a range of their own,** 3 months, 6 months or all. With the range of the page they are empty most of the time: a pair needs at least 7 days, and a weekday needs several weeks.

- **A heading over the last two parts, “Your patterns”,** as in the working sketch, with their one range: 3 months, 6 months
  or All. It isn’t kept in the address, and it starts at All each time the app opens. Both parts are worked out after the top
  of the page shows.

**A part without enough days is one line** that says what it needs: By weekday, how many weeks more; the links, a second metric or
more days. With “Next day” chosen, How your metrics move together stays, so there is a way back.

## By weekday

- **One sentence first:** “You study German on 83% of Tuesdays, and on 13% of Fridays.”
- **Chance or average.** Chance is the share of Mondays, Tuesdays and so on when it happened. What “it” is depends on the metric, one rule for its seven days, worked out over the whole range, and the sentence says it: a goal for each day, reached; a yes or no, done; “none at all”, a day without; levels, above the first one; an average, above your own average; any other total, done or above your average, whichever splits your days closer to half. Average is the usual amount on that day.
- **Seven bars and a dotted line** for your average on any day.
- The bar stands in a pale column that is 100%, so 83% looks like 83%.
- **Pressing a bar opens that day:** the list beside it becomes “Your Tuesdays”, with the chance of each metric and how it differs from any other day. The numbers are the ones of today’s grid.
- **“Your clearest weekday habits”** lists up to five patterns of all metrics, only the ones that are at least “probably a habit”, and says so plainly when there is none. A tap shows one in the bars.
- **“Compare every metric”** opens the grid of today, with all metrics and all days.
- **It says how sure it is,** by the number of days and by how far that day is from the rest: “a clear habit”, “probably a habit”, “the days are quite alike” or “too few to trust yet”. With many metrics some weekday always looks special by chance, so the two marks are strict: 3.5 and 2.6 standard errors (25 Dec).

### Its finer points

- **It opens on the metric with the clearest habit,** so the first sentence says something. Once you pick one, it stays.
- **The sentences are the same for every metric,** because the app can’t know the verb of a metric you make: “You said yes to
  Exercise on…”, “Water was 2.3 L or more on…”, “You went without Alcohol on…”, “There was some German study on…”.
- **A goal for each day is today’s goal, for every day of the range,** also before it was set. It is one rule for the seven
  days and the sentence says it. It isn’t a result, so it can differ from “goal met”, which judges each day by the goal it had.
- **The lists say what a chance is of** when it isn’t “done”: “without it: less often on Sundays”.
- **The exact chance has to be small too.** 3.5 and 2.6 are standard errors, and with something rare two or three days by
  chance go that far: 23 rare habits gave a false “clear habit” in 11% of the runs. So the exact chance of so many days must
  also be as small as those two marks mean. With it, it is about 2% in every case tried. No new number: it is the same two
  marks, checked in another way.
- **The bright bar** is the weekday of the habit, which can be a low one, and the highest when there is none.
- **An average’s bars don’t start at zero,** but a fifth under the lowest weekday, as in the sketch; from zero, 7 and 8 hours of
  sleep look the same. The line under them says where they start. A total starts at zero, and below zero it hangs.
- **“Compare every metric” follows the switch:** the average, which is the grid of before, or the chance. A name shows that
  metric in the bars, as in the sketch, and a button beside it opens it in the main chart, which is what the name did.
- **The notes over the old grid are gone** (“has been highest on Mondays”): the sentence, the habits and the bars say it, with
  a stricter mark.
- **The lists leave archived metrics out;** the bars and the grid have them, with their mark.

## How your metrics move together

- **Two ways in.** On one side, the strongest links the app found, in two groups: “Move together” and “Move opposite”. A menu keeps only the links of one metric, as step 7.5 of the plan asks. On the other side, two menus to choose any two metrics, with a button that swaps them.
- **Each link is a short sentence,** “More sleep, more energy”, with four small marks for its strength: weak, moderate, strong or very strong. A pair with no clear link says so.
- **It shows how it knows:** the app splits your days in two groups, those with more sleep and those with less, and puts the average energy of each side by side, with the difference.
- **Three drawings of the same pair:** “Average”, a line with a soft band for the middle half of the days; “Each day”, a dot for each day; and “Over time”, both metrics as lines, each with its own scale. One sentence says how to read the one you see.
- **The axes explain themselves:** “↑ Energy, out of 10” on top and “Sleep, hours a day →” below. The arrow says which way is more.
- “Next day” looks at whether today’s metric goes with tomorrow’s other one.
- “Open both in the main chart” sends the pair there, with all its ranges.
- The warnings of today stay: how many days, how sure, the checks for weekends and drift, and “never proof of a cause”.

### The links

- Correlations use the palette's main colour (together) and its second one (opposite), never past 42% so their text
  stays readable. How sure a pair is never uses a goal colour.
- **A sentence for any two metrics.** “More Sleep, more Energy”, “Days with Exercise: less Stress”, “More Coffee, Exercise less
  often”. The app can’t know the verb of a metric you make, so a yes or no is “Days with…”. A yes or no with two words of your
  own and no goal is said by its word: “Days with “Office”: more Stress”.
- **“Higher” and “lower” only for a state,** an average in kg, lb, cm, bpm, %, °C, °F or mmHg: “Higher Weight”. Everything else is
  more or less, steps too.
- **The order of a link:** a yes or no goes first, because it makes two kinds of day. Among the links of one metric, that
  metric goes second: they say what goes with it. The next day, the day before goes first.
- **The links of one metric show them all, up to six,** also when they are in its own category. The limit of two per category
  is for the list of all the metrics.
- **Four marks and a word say how strong it is.** One that could be chance, or with fewer than 14 days, says it under its sentence.
  “Same category” is gone from the list, as in the working sketch.
- **The same metric twice** says so on the same day. The next day it is a pair like any other: whether one day goes with the
  day after.
- **The grid of all pairs is folded, under everything,** behind “All pairs”.

### The chosen pair

- **The order is yours.** The first metric makes the two groups and is the one across; the second is what is averaged. The
  button between them turns it round. Before, a yes or no was put first by itself.
- **The two groups are split at the median, as before,** so they can be uneven: sleep comes in half hours, and many days have
  the same. Each is named by what it holds: “Days with 8 h or more of Sleep”, “Days with less Sleep”. A total that is often
  0 is “Days with Coffee” and “Days without Coffee”.
- **The second metric is an average, or a share of its days** for a yes or no (“37% with Exercise”). For levels, the share at
  the level that splits your days nearest to half or above, because levels have no average.
- **The difference is worked out from the two numbers as you read them,** so it always adds up. When the two groups go against
  the link, one line says that a few unusual days may be behind it.
- **With no clear link the page says so:** “No clear link between Alcohol and Energy”, and in the box “Nothing reliable yet”.
  The numbers stay.
- **“Average”:** a column for each answer of a yes or no, of levels and of a rating of up to 7 values; along a number, 2 to 5
  groups of days, each of a fifth of them and of about 4 days or more. The box or the band holds the middle half of the
  group’s days. With fewer than 7 days a group is pale and says “too few to trust yet”.
- **“Each day”:** a dot for each day. Days with the same two numbers stand side by side, so none hides another.
- **“Over time”:** averages of the last 7 days, up to 90 places, or one every 6 px on a phone. A metric logged too seldom for
  them, as a weight, is its own days joined, and the sentence says it.
- **“What it could mean” is folded.** The checks for a drift and for weekends, how many days there are and “never proof of a
  cause” are always in view.
- **“Open both in the main chart” keeps the range that is there.** With the same metric twice there is no button.
