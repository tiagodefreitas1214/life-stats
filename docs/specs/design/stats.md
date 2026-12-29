# Stats: the range and the main chart

The rest of Stats: the cards and their records in [`stats-cards.md`](stats-cards.md); Months at a glance, By weekday and How your
metrics move together in [`stats-patterns.md`](stats-patterns.md). How each kind of number is drawn, on a card and in the main
chart, is in [`charts.md`](charts.md), and how a goal is judged over a range in [`judging.md`](judging.md).

## Stats, part by part

It is the most important section. The order from top to bottom is fixed: the range, the main chart, every metric in this range as a card, Months at a glance, By weekday, and How your metrics move together.

![The whole Stats section on a laptop in dark, with two cards turned to their records](stats-laptop-dark.jpg)

Working sketch: Stats on a laptop, dark, top half and bottom half. Sleep and Water are turned to their records.

![The whole Stats section on a laptop in light](stats-laptop-light.jpg)

Working sketch: the same in light.

![The whole Stats section at phone width, in five strips](stats-phone.jpg)

Working sketch: Stats on a phone, from top to bottom in five strips, with the bar at the bottom of the screen.

## The range

- **Week, Month, 3 months, 6 months, Year, All, or any two dates.** The arrows go to the whole week, month or year before, or by the
  picked days. From “This month”, with its days so far, they go to the whole month before. The date opens From and To.

- **All of them stay in view,** also on a phone, where they take two lines: a menu would hide the ones used most.
- **Pressing the chosen range again** comes back to the one still running, from any earlier one.
- **The change against the period before** compares the same days while a range still runs, also for 3 and 6 months and a year.
- **Two picked dates** move by their own length. Where the data starts, the last step is shorter.
- **One month of Months at a glance** opens as that month, with its arrows, and no longer as two dates.

- **An old address with “12 months” opens the year its last month is in,** with the metric and the grouping it had.

- **Where the main chart starts:** 3 and 6 months start with the metric, and so does All over several years. A year, and All
  inside one, always start in January, except in a metric’s first 45 days, when an average goes by day and fills the chart.

## Two dates in Stats

They share one calendar, two months wide on a laptop and one on a phone:

- The first press is “From”; the second is “To”. A second press before the first becomes the new “From”. The same day twice is one day.
- The days between have a soft band, which follows the mouse before the second press.
- “From” and “To” can be typed. A “From” typed after the “To” empties the “To”. They never swap.
- **Stats changes only with “See 16 days”,** which counts them as they are picked. Esc and a press outside change nothing.
- “From an event” has the last 3 events, and the rest behind “More”.

- **The box in the main colour is the one the next press gives.** Pressing a box chooses which one that is, so one date can
  be put right without the other.
- **After a “From”, pressed or typed, the next press is the “To”.** Only a “To” typed first is kept when a day before it is
  pressed: it was given for that.
- **A “To” typed before the “From” stays in its box, with the reason.** It is read again once a new “From” makes it good.
- **An event is like its day.** After a “From” of any kind the row says “To an event”, and one later than it is the “To”.
  With no “From”, it gives the “From”, and the “To” is today.
- **“More” shows all the events in the calendar's place,** so the window keeps its size.
- **The months on screen are those of the date just given,** and never one with no day to choose.
- **Under 700 px there is one month,** with the button at the foot of the window.
- **The same dates as before change nothing,** and add nothing to the address.
- **An address with its two dates the other way round** still opens on those days, as before.

- Events on the same day are one choice.

## The main chart

| Part | How it is drawn | Why |
| --- | --- | --- |
| Days that connect (sleep, mood, weight) | A soft shape, even from top to bottom | It rises and falls |
| Amounts that add up (km, cups, hours of study) | Capsules from zero, one per day, week or month. A month and a year also have “So far” | How much, and how much is left |
| Yes or no, levels, “none at all” | By day, a calendar with a circle per day. By week or month, capsules for a yes or no and columns for levels | The circles show which days, and the capsules how many |
| Average | A 3 px curve in the main colour: by day, the last 7 days; by week or month, each one’s own average | It moves |
| Goal | A straight line of dots in the text colour | It stays still |
| Ideal | A straight line of long dashes in the ideal’s colour, with “ideal” and its value at the right end. The shape differs from the goal’s dots, because in Green & amber both lines are black or white | An extra, not a duty |
| Timeline event | A small diamond on the base line | It explains a dip |

- The shape is 46% of the main colour, even, in light and dark (26 Dec, it was a gradient). The line has a thin edge in the card’s colour all along, so it reads over it. The band from the lowest to the highest day, by week or month, is quieter.
- **The legend names the average, first and larger:** “7-day average”, then “Each day”; by week or month, “Average of each week”, then “From the lowest to the highest day”.
- A goal that changed makes its line step, as today.
- A yes or no is never drawn day by day as a line. That is today’s rule. Its days are a calendar, and its line counts the days done in each week.
- One button picks the metric from a list with icons.
- Tapping the chart reads a day.
- On a phone, a year is shown by weeks. Day by day over a year is for the laptop, except a yes or no and levels, whose twelve small calendars fit three a row.
- **Line, capsules or dots:** the code already decides it (`summary`, in `stats.ts`). A metric summed up as an average gets a line; one summed up as a total gets capsules; a yes or no gets dots by day. Keep that rule, so Water, an average, stays a line.

- **Below the goal is visible without reading.** The line itself says it: pale below the goal, full once it is met, and in the ideal’s colour above the ideal. Behind it, a soft shape shows each day. There are no dots. A week that isn’t complete is left out of the line, because it can’t be judged yet.
- **Yes or no, and levels, by day:** a calendar with a dot per day, or a circle that fills for levels. A big dot is yes, a tiny one is no, also when it is the default. A day with no value at all has no dot, and needs no mark or legend. Yes days in a row are joined by a soft band, and with “none at all” the clean ones. A month shows the week’s total and its sign at the end of each row; a longer range shows one small month beside another, each with its total and its sign. This is the monthly calendar per metric of step 7.2 of the plan, agreed on 24 December.
- **The same metrics by week or month:** a capsule of the days done, against the goal and the ideal, or a column of levels. This is where you see it change over time.
- **Cups, hours and other totals:** capsules by day, week or month. See “Amounts that add up”.
- **Timeline events** are a diamond on the base line with a thin line up. Pointing at that day, or tapping it, shows what you wrote.
- **Reading a day:** a line follows the finger or the mouse, with the date, the value, how the goal went, the second metric and the event. A button there opens that day in the Log.
- **The pointer never jumps:** its circle sits on the line, a smaller dot marks that day’s own value, and the label keeps to one side of the line. It stays on the nearest day, also between two days and past today.
- **Each axis says what it measures** in two or three words at its end, such as “hours a day”. With two metrics, each axis has the name and the colour of its line.
- **Comparing two metrics** draws two solid lines, each with its own scale: one in the main colour, the other in the palette’s colour for a second line. Goal lines hide meanwhile, so the picture stays clear. The axis, the name and the label have the colour of their line, in a shade that reads as text (4.5:1).

  | Palette | Second line, light | Second line, dark |
  | --- | --- | --- |
  | Blue & violet, Coral & indigo | The text colour | The text colour |
  | Ink & mint | `#00806a` | `#1fc7a2` |
  | Green & amber, copper | `#d4602a` | `#ff8a5c` |
- **From one time of your life to another:** besides two dates, the range can go from one Timeline event to another, such as “since the move”.
- **A change of metric or range** draws the chart again from left to right in 650 ms.

![Two metrics compared, in the 8 looks](session-2/two-metrics.jpg)

*The line*

- **By week, the line is each week's own value,** not a 4-week average: it is what the goal judges, and what the sketch
  shows. By day an average is its 7-day line, from 10 days on.
- **Weeks and months at the edge of a range are whole ones.** A week cut by the 1st of the month was read by half its
  days. The week or month still running isn't on the line; reading it says “so far”.
- **Days with no value** leave a thin dashed line across the gap. A metric that keeps its last value (a weight) has one
  line, and its last value goes on as dots up to today.
- **By day, Saturdays and Sundays have a faint shade behind them,** while a day is 3 px wide or more.
- **“Stay between”** is a band behind the line, with no soft shape. **A goal by month** gives the line one colour, and
  each month a level bar, with its value and sign under it.
- **With two metrics by day,** what is done on days is drawn as its last 7 days, never as single days.
- **The words of the goal** are beside the lines on a laptop and on them on a phone.
- **An axis stops at the limits of what can be logged:** no “−1:00” under an hour outdoors.

- **The ideal's dashes and the bar of a month's average have the same edge as the line,** and the bar is no longer see-through:
  over the shape both were at 1.6 to 1.9:1.
- **With two metrics there is no shape, so no edge:** the lines keep their glow.
- **The legend names the line in every range,** “Each day” too when there are too few days for an average.
- **With a goal by month in a year,** each month's figure and sign go under its name, and only the sign where the figure
  doesn't fit.

*The calendar*

- **The days of another month in the first and last week** are there, fainter, so each week's total adds up. The days to
  come have their date and no mark.
- **A week has a sign only for a goal by day or by week.** A goal by month has it on the month. The week still running
  of a daily goal says “so far”, never good or bad.

- **The number over the chart** of “none at all” is the days since the last slip.

*Capsules*

- **The words of the lines** are beside them on a laptop, and in each picture’s title where the chart is narrower than 480 px
  or they would take a third of it.
- **A week the month cuts** says its whole total, the days of the other month too, with its bracket open on that side. Where
  the weeks have no room, the months’ totals take their place. By week, a goal by month has its months’ totals.
- **“None at all” by week or month:** the capsules count the slips, and a 0 is a clean week.
- **Where the chart starts:** 3 and 6 months, and All over several years, start with the metric; a week, a month, a year, two
  picked dates and All inside one year keep their whole frame. “So far” starts on the metric’s first day. All goes day by day in a metric’s first 45 days.
- **At most 62, 125 or 186 capsules,** by the width of the window (up to 640 px, up to 999, wider): that is what keeps them at
  3 px or more. When even the months don’t fit, the chart goes by year, and the bar says “Year”.
- **The label never covers its mark in any chart,** the line and the dots too. It says a week by its month, with its dates,
  and so does the table, which has a “So far” column.
- **The number over each capsule** is there up to 14 capsules, if every one fits.
- **A paused or skipped day** has no mark, as a day with no value: the label says which it is.
- **The legend explains the pale and the strong** only where the capsules themselves are judged. In a month with a goal by
  week, a strong day is only a larger one.

*Reading*

- **“Open in the Log” shows once a day is held** by a press, a tap or the arrow keys: with only the mouse over the chart,
  the label would run away from it. Escape, a press outside or the same day again lets it go.
- **A day of a weekly goal** says how its week goes, never good or bad by itself.
- **A limit that was passed** says “Past the limit” here too, not “Not reached”.
- **The list of metrics** goes by category, each with its icon, the archived ones last. It is a real list of the browser
  drawn in our look, so its keys, typing a name to find it and what a screen reader says are the browser's own. Where a
  browser can't draw one (not the app's), it is the names alone. On a phone the second list goes under the first where
  the two names don't fit side by side.
- **In Spanish a slip is “desliz”** everywhere. It was “recaída”, which sounds like an illness.
- **A name of 60 letters** is cut with “…” only over an axis, where there is half the width.

*Under it*

- **One quiet line** says how many days have nothing logged and how many were skipped.
- **A metric that was measured another way before** has a mark, with “show those days”. “Explain this pair” is under a comparison.
- **“Show as table”** has every day, with a way to edit each one.

![Six states of the main chart: calendars of dots for reading and coffee, weekly line for exercise, sleep against stress](main-chart.jpg)

Working sketch, the main chart: a month of yes or no; a month of cups; three months side by side; days per week as a line; every month since March; and two metrics together.

## The “i”: how to read a chart

- **A round button with an “i”** at the top right of the main chart, Months at a glance, By weekday and How your metrics move together. Never on a card. It is 44 px, with a shadow under the mouse and the palette’s colour while open.
- **It explains the kind of drawing on screen,** with a small made-up example and three short sentences, their first words in bold. It changes with the range, the grouping and the metric. With two drawings, “So far” and its capsules, it explains both. It never reads the user’s data and never talks about their metric.
- **For two metrics it is longer,** and a button inside opens “How are they compared if they are measured differently?” in the same panel, with a way back.
- **To close it:** an X at the top right, Esc, a press outside, or the button itself. The focus goes in and comes back. On a laptop it is a panel over the chart, inside the window; on a phone it comes up from the bottom.
- **The panel opens under its button** while all of it fits there. If not, it opens beside the button, as high up as it needs, so the button stays in reach; in a window too low for it, it scrolls inside.
- **With two drawings** the title is “How to read this chart”, and each has its own name over its example.
- The examples use the same tokens in the 8 looks, and are hidden from a screen reader, which reads the sentences. The words are in [`explanations.md`](session-3/explanations.md).

![The “i”: where it is, its three states and its panel](session-3/info-button.jpg)

### Its finer points

- **Only what is drawn is explained.** A sentence that would be false for the drawing is left out: gaps, where a blank day
  keeps the last value; the part of a goal that isn’t drawn; “where they cross”, with no line to cross. With nothing drawn there is no button.
- **Five sentences were added** to `explanations.md` for drawings it had no words for: “The line joins the value of
  each day” (fewer than ten days), “The dots are what all those days ask for” (two picked dates), “Each column is a year”,
  “More dots together are more days like that” and “The short line is the average of each group”.
- **One sentence went:** the band of levels by day. No band is drawn there, and with “none at all” it has its own words.
- **With the grid of all pairs open,** its explanation goes beside the pair's, under “How to read this chart”.
- **The examples are on the developers' page** (`/parts.html`), all of them, where the contrast is read in the 8 looks.
