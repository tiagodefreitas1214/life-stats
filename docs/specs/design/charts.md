# How each kind of number is drawn

For the cards of Stats and, larger and with axes, its main chart. What each screen does around them is in
[`stats.md`](stats.md) and [`stats-cards.md`](stats-cards.md); the small drawings of the Log are in [`log.md`](log.md), "Metrics without
a goal". The shape of each line says what it is, so a chart can be read without a legend.

## Two kinds of number, two kinds of drawing

- **An average** (sleep, mood, weight, and any amount whose maker chose the average): the line with its soft shape. See `averages.jpg`.
- **A total** (study, coffee): capsules that start at zero. A 0 is a small dot on the floor, and a day with no value has nothing at all. An amount that can go below zero, such as a balance, hangs from the zero line.
- **Yes or no:** dots. A count of days done, by week or month, is a total too: capsules.
- **Levels** and “none at all” are circles that fill, and columns. See “Levels”.
- **“Stay between”** and a metric measured another way before keep their own drawing.

![Sleep, mood and weight as lines with their soft shape](session-2/averages.jpg)

## Amounts that add up

The same on the cards and, larger and with axes, in the main chart.

| Range | What it shows |
| --- | --- |
| A week | One capsule per day, Monday to Sunday, each with its value |
| A month | Two charts, clearly apart: “So far”, the total growing day by day, above; “Each day”, one capsule a day, below |
| 3 and 6 months | One capsule per week |
| A year | “So far” above; “Each month”, one capsule a month, below |
| All | One capsule per month. With every day in one calendar year, it is drawn like a year |

- **The two charts are never mistaken for one:** each has its own box, background and title, and there is a space between them.
- **A calendar year always goes by month,** however few of its days have passed. Two picked dates follow the row nearest to their length.
- **The main chart keeps its own choice** of day, week or month, which rules the capsules. This table is only where an amount starts. A yes or no starts as before: by day up to three months, then by week or month.
- **By day in the main chart,** each week’s total is under its days, with its sign.
- **When the goal was met or the limit passed,** “met on 18 Dec”, “limit passed in August”, is about the total of the whole range, so it is said only beside “So far”, on a card and in the main chart (27 Dec).
- **A number never reads as the goal while the result is the other one.** For a limit of 2 passed with 2.03 it says 2.03: it shows the decimals needed to tell them apart, on cards, in totals, in the months and in the label under the mouse (27 Dec).
- **A capsule is exactly as high as its value,** with its corners at most half its height, and never under 2 px, so a small one isn’t taken for a 0 (26 Dec, it was never lower than it is wide).
- **A capsule is never narrower than 3 px.** Where it would be, the next grouping takes its place, and that one isn’t offered.
- **On a phone** a card has the capsules alone. The main chart also has “So far”.
- **Comparing two metrics** stays two lines.

![A week, a month and a year of study and of coffee, in capsules](session-2/amounts-week-month-year.jpg)

![Study by week from August to December, in four looks, with the label under the mouse](session-2/amounts-3-and-6-months.jpg)

### Their finer points

- **What is asked is worked out in one place,** `metrics/total.ts`, for a range still running too: the days to come ask like
  the others, a pause already planned takes its days off, and a day left blank asks for nothing. In a range that is over it
  is exactly the number the app compares with, checked on random goals and days.
- **A chart has one scale,** the one of the goal in force at the end of its range. With a goal for each day, or an average
  by week, every weekly capsule is a day's average; otherwise it is what the week adds up to.
- **An amount asked for on set weekdays** has its line on those days alone. Its weeks and months add everything up, with
  no line.
- **“Stay between”** is strong from the lower of its two numbers up. The band says the rest.
- **A capsule with no line beside others that have one** stays pale, so it never looks like a goal reached. A month broken
  by a pause is strong when the app says it was met.
- **A yes or no by month** has what that month asks, 12 days for “3 days a week”, and its line goes where the app says
  something else.
- **All starts by day in a log's first 45 days,** and by month after that.

## The goal or limit on the chart

- **A line of dots at what is asked,** with its words (“goal 20 h”, “limit 2 a day”), wherever the drawing has the goal’s own scale: a goal for each day on the daily capsules, one by week on the weekly ones, “So far” at what the whole month or year asks, and “Each month” at what each month asks.
- **Where the scale isn’t the goal’s, there is no line,** only words: “6 of 5 h”. A single day of a weekly goal is never good or bad. (“Met on Friday” stood there too: a week has no “So far”, so it isn’t said, 27 Dec.)
- **Weekly capsules with a goal or limit for each day** show the average per day, with the user’s own number as the line. A daily limit is never added up over a week.
- **What is asked** comes only from `metrics/total.ts` (ADR 0022).
- **It always agrees.** In a finished range, “So far” ends at or past the line exactly when the app says that the goal is met, or that the limit was passed. Where it can’t, there is no line and the words say it. The list is in [`app-numbers.md`](../app-numbers.md).
- **A range still running** keeps the app’s judgement for its words and colours. The line is what the whole range asks, and the text says what is left: “3 left for 7 days”.
- **A goal that counts days,** on an amount, has its line only on daily capsules, at the amount that makes a day count. On a yes or no, the capsules count days themselves, so the line is there by week or month. “Stay between” is a soft band. “None at all” and “every N days” have no line. The ideal keeps its line in the main chart only.

## One colour, stronger with more

- **One hue of the palette** in a capsule, with no amber and no violet. More intense means more: brighter in dark, darker in light.
- **There is a clear step at the goal or limit.** Below it, the pale part of the scale; at the goal or above, or over the limit, the strong part. “So far” does the same past the line.
- **With no goal,** the whole scale, by the largest one shown.
- **Three tokens per look,** low, middle and high, at 0, 0.55 and 1 of the scale. Below the goal goes from 0 to 0.20; at the goal or above, from 0.62 to 1. Every tone has 3:1 against the page, the card and the inner box.
- **Colour is never the only sign:** the height against the line and the words say the same.

| Look | Low | Middle | High |
| --- | --- | --- | --- |
| Blue & violet, light | `#4f8ed6` | `#0b63c4` | `#042f5e` |
| Blue & violet, dark | `#3f7ba6` | `#4db2ff` | `#c9e9ff` |
| Coral & indigo, light | `#d56f55` | `#c23f22` | `#6a1d0c` |
| Coral & indigo, dark | `#a8614c` | `#ff8a66` | `#ffd9cc` |
| Green & amber, light | `#5b9672` | `#1f6b3c` | `#0a331b` |
| Green & amber, dark | `#5b8a70` | `#a4e0bd` | `#e6fff1` |
| Ink & mint, light | `#8c8c92` | `#4a4a50` | `#17171a` |
| Ink & mint, dark | `#77777f` | `#c4c4cc` | `#ffffff` |

They are `--tone-low`, `--tone-middle` and `--tone-high`, and the contrast test reads them.

## Yes or no in each range

The same dots in every range: 7 large ones for a week; the calendar for a month; weeks across and days down for 3 and 6 months; twelve circles, one a month, for a year; a dot per month, in rows by year, for All with several years. A “no” is a small dot, whatever a blank day counts as, except on the card of a week, where it is a grey ring; a blank day has none. A “no” on a day the goal doesn’t ask for keeps its own mark. The dots grow to fill a card that stands beside a taller one, as far as its width allows.

![A yes or no over a week, a month, 3 and 6 months, a year and all time](session-2/yes-no.jpg)

- **All is a dot per month,** except in a log's first 45 days, when it is a week or a calendar: one dot for all of it would say
  nothing. Two picked dates follow their length: up to 45 days, up to 200, one year, or more.

- **A dot that is a week or a month** is as large as the share of its days that were done. Its tone has the clear step only
  where the goal is of days in that same week or month; otherwise it goes from pale to strong with the share.

- **A week the year cuts** goes to the month its own days are in, first in January or last in December.

- **A week** has the days to come as faint dots, and nothing for a day with no value. **A day the goal doesn't ask for** has a faint
  line, never a “no”.

- **The Logging card** uses the same dots, in every range.
- **On a phone** the dots have sizes of their own, about half as wide but never half as tall. A name of a month is a letter,
  every other weekday has its letter, and a year is “’26”.

- **The numbers in the calendar of dots** are written only when every one fits.

## Levels

Decided 26 December. The Log and Stats speak the same language: a full circle is a lot, on both.

- **A day is a circle that fills like a glass:** empty is the first level and full is the last, in between by its place among the levels in use that day, to the power of 1.3. The first level is the one with the lowest score, wherever it stands on screen. It is one calculation for the tiles of the Log, its small drawings, the cards and the main chart.
- **“None at all”,** for a yes or no and for levels: a clean day is an empty ring in the main colour, and a slip fills in amber, whole for a yes. A soft band joins the clean days in a row.
- A day with nothing logged has no circle. Paused, skipped and not asked for keep their marks.
- **Up to 3 months, a circle a day. From 6 months on, columns:** one a week for 6 months, one a month for a year and for All, and one a year when the months don’t fit.
- **A column is as high as its number of days,** in one part for each level, the strongest on top. In 6 months a whole column is the 7 days of a week, the same for every metric; by month, the tallest one fills the card, and the number of days is above each.
- **Is the first level “nothing”?** It is with a “none at all” goal, or where less is better, or, where neither is better, when a blank day counts as it. Then its days are left out of the column and of its number. Elsewhere it is something that happened (“Bad” sleep): it is an outlined, empty part at the bottom, and the columns have no number above. The rule is read at the range’s end, for the whole drawing.
- **The tones:** the first is 42% of the colour over the card, the last is the whole colour, the rest in equal steps. Every part has a thin outline in the whole colour, so the pale ones have 3:1 too. The label under the mouse always says the level and its days. The colour is amber for “none at all” and the main colour for the rest.

![Levels in every range of a card, where the first level is nothing and where it isn’t](session-3/levels.jpg)

### Their finer points

- **The band is only in the main chart,** as before: a card's circles stand apart, as in the picture. It goes between the
  circles and never behind an empty one, where it looked like something in it.
- **Today, still to answer, is a ring in dashes** on the card of a week. It was a plain ring in the text's colour, which in
  Ink & mint is the very ring of an empty day.
- **On the card of a week a “no” stays a grey ring,** as in `corrections.jpg`, because there the small dot is a day still to
  come. In the calendars, and from a month on, it is the small dot.
- **A circle that is a week or a month** under “none at all” speaks as its days do: empty without a slip, and filled in amber
  by the share of its days that have one. Those of levels are columns.
- **A lower level that was retired** isn't a slip, in the drawing as in the count.
- **When the goal “none at all” began or ended inside the range,** the legend has the levels and one line more for a slip.
- **Everything is read on the range's last day,** once for the whole drawing: whether the first level is “nothing”, and how
  strong each level is. A retired level is there only if a day of the range was logged with it, in its own place.
- **A number is over a column only by month or year, only where the first level is “nothing”,** and only when they all fit.
  Elsewhere a column is every day logged, and the number would say how much was logged.
- **No goal line,** in the main chart either: a goal is about some of the levels and a column has them all. How the goal went
  is above it, as always.
- **A week or a month with nothing but the first level is a dot on the floor,** and what is under the chart names it.
- **What a column says** is its days and then each level's: “7 days”, “2 bad · 3 ok · 2 good”.
- **Two picked dates are circles up to 92 days,** columns by week up to 200, and by month from there on.
- **A week the range cuts is whole,** as the capsules of an amount are.

- **The same metric with no goal** shows when it happened and how much, with no judgement: no green, no amber and no word such as
  “slip”. Many people only want to see it.
- **Paused and skipped days** never look like a “no”.

## A year

January to December of one year, with its arrows. “12 months” goes; an old address with it opens Year. All, when every day is in one calendar year, is drawn like Year; in a log’s first 45 days it goes by day. With several years it stays as it is until Phase 7, except levels, which have their columns.

| Kind | On a card | In the main chart, as it starts |
| --- | --- | --- |
| Amount that adds up | “So far” above and “Each month” below. On a phone only “Each month” | The same two charts |
| Average | A line a week with a soft band from its lowest to its highest day, the letter of each month, and under it that month’s average. On a phone, no averages | The same line and band, with the axis |
| Yes or no | Twelve circles, one a month, with the number of days inside, filled by its share of the days that count. “None at all”: its slips inside, filled in amber, and empty in the main colour with none | Twelve small calendars, a dot a day, each month with its name and its number |
| Levels | Columns by month | Twelve small calendars, a glass a day; the month’s number only where the first level is “nothing” |

- **The twelve circles use the height they have:** two rows of six, or three rows of four where that makes them larger, as beside a taller card (27 Dec).
- A month to come is a faint empty circle, never a zero. A month with nothing logged is not a zero either.
- The main chart keeps its choice of day, week or month. Twelve calendars are “Day” for a year.
- **Each month’s name in the twelve calendars opens that month.** On a phone, a tap on a month opens it.

![A card of Stats over a year: two amounts, an average and a yes or no](session-3/year-cards.jpg)

![The main chart over a year, for four kinds of metric](session-3/year-main-chart.jpg)

### Its finer points

- **All, in a log that is in one year, has that year's frame:** January to December, and “So far” for an amount. Its days,
  its dates and its figures are those of All.
- **It goes by day up to 45 days,** as before. From the 46th on it is a year.
- **What fills a month's circle is 34% of its colour,** the strength the shape under a line had, so its number reads in every
  palette. At the 42% of the columns it falls to 4.2:1 in dark Ink & mint.
- **A month before the metric began, one with nothing logged and one to come are the same circle,** faint and with no number.
  Under the mouse one that has passed says “Nothing logged”. A real 0 has its number and the outline in the main colour.
- **“None at all” has its slips as the number,** as Months at a glance does, and a 0 in an empty circle without one.
- **The averages under the letters show only where all twelve fit:** never on a phone, nor from 1,000 on, and in smaller
  words where they are long, such as “7 h 30”. All of them or none.
- **Every kind of drawing grows beside a taller card,** not only the dots: a line, the capsules, the columns and “So far”. The
  dots grow until their rows are as far apart as their columns; what is left goes above and below them alike.
- **Two long picked dates in one year have a circle for each month they touch,** with only the days inside them.
- **In a week the circles are larger from the start,** as wide as their column lets them.
- **Beside a month's number in the twelve calendars, a laptop keeps the goal's sign.** The picture has only the number, but
  the sign was there already. On a phone there is no room for it, and the name of the month says it to a screen reader.
- **The twelve have no weekday letters,** as in the picture, and the band that joins the days in a row stays.
- **A month before the metric began or still to come is only its name,** in a quiet colour, and its row closes up.
- **On a laptop the month's name is pressed, on a phone the whole month.** A day of it can be read on both: with the mouse or
  the keys, and on a phone with the slider.
- **A year framed from January to December is for more than 45 days.** In a metric's first 45, an average goes by day and
  fills the chart. After that it starts by week, also on a laptop.
- **The frame holds by day and by month too, and with two metrics.** The months are named, or all by their letter where one
  doesn't fit.
- **A week or a month with nothing logged was a 0 for the scale,** so the axis of a weight started at 0. Now it isn't.

- **On a phone the twelve circles** are always four to a row.

## Reading a chart with the mouse

- **Pointing at a capsule, a dot or the line shows its label,** on the cards and in the main chart: which day, week or month, the value, the dates, and how the goal went. “1st week of August · 10.5 h · 3–9 Aug · ideal”.
- **A week belongs to the month of its Thursday.** Its dates go with it, so nobody has to count.
- **The pointed one gets an outline.** The label never covers it and never leaves the card.
- **On touch, only the main chart has it:** a tap on a card turns it. The keyboard and screen readers read the days in the main chart.
