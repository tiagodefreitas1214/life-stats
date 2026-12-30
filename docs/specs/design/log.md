# The Log

The section the app opens on: the streak, the lists, then one card per category with a row per metric. The parts it is made of,
menus and the calendar are in [`design.md`](../design.md); the ring of a row in [`ring.md`](ring.md).

- **The Log is always rows inside one card per category.** Categories keep their order. Lists stay as a filter above them.
- **There is one total per day** for an amount. You raise it during the day or type the final number at night: nobody has to
  choose between adding and replacing.

![The Log on a laptop in dark and light, in two columns](log-laptop.jpg)

Sketch of 24 December: the Log on a laptop. The text and the newer pictures below win over it.

## Around the rows

- **The day's menu** (the three dots at the top) has “Days to fill in, and skipped” and “Delete this day”. “Skip this
  day” and “Pause everything…” stay in view at the foot.
- **“Next day” stays in its place on today, turned off,** so nothing beside it moves. “Back to today” shows only on
  another day.
- **The category's name is inside its card,** as in the first drawings, which are newer than the sketch. The name opens
  the menu; the rest of the line folds it. Folded, the whole line opens it.
- **Two columns from 1000 px wide.** Each category goes to the shorter column so far, by its rows and in your order.
  Folding one never moves another to the other column.
- **The streak and “This week” are only on today's Log.** A streak shorter than the best one says the best too.
  “This week” counts each goal once, by the state of its ring; a paused metric isn't counted.
- **The save's words** are in the top bar on a laptop, and at the foot on a phone. When it fails, a message with Retry
  stays at the bottom of the window until it is saved.

- **The “This week” card** beside the streak says how many goals are in each state. Not on a phone, where the Log is already
  long. Its third count is “not reached”, because it adds goals and limits together. It waits until something is logged.
- **The count beside a category's name** is only of the metrics that wait for an answer: required ones, and optional ones with
  no default. A category where nothing waits shows no count.
- **“Next: Journal”** is under the row just answered, and also opens Journal's row.

## What folds a category

- **It folds to one line with “4 of 4” once everything in it that needs an answer is answered.** A press opens it again. An
  optional yes or no, or a +1, counts as no or 0 without a tap, so it never holds the category open. A category with only those
  folds when all are pressed. Nothing is stored for them.

- **A category folds by itself only on today's Log,** once its open row is closed and everything is saved. The choice
  made by hand lasts while that day is open, and nothing is stored. Today's finished categories are already folded when
  the Log opens again.

- It folds once the open row closes, never under a finger, and not while the last answer in it offers “Next: …”, so the button is
  there to press. A category with a single metric folds the same way.

## Days to fill in

A notice on the Log that opens in two parts, as the code tells them apart: days with a required answer missing, and days with
nothing logged at all, when the user wasn't there.

- **“Days to fill in” counts days,** and a day with nothing logged at all is said once, in its run, not again metric by
  metric. The first day that is over is there the next morning.
- **Each answer can be skipped alone** as well as all together, as the old page did.
- **The year goals that wait to be checked** are on the same notice, before the days and counted apart: [`goals.md`](goals.md#on-the-log).

## From the ring to Stats

Pressing a metric’s ring on the Log opens that metric in the main chart of Stats. The small drawing of a metric without a goal does the same. The metric’s name still opens its menu.

- **The range is around the day open on the Log:** its week for a goal by day or by week; its month for a goal by month, every N days, “none at all” or no goal; its year for a goal by year.
- **Back,** also the phone’s, returns to the same day and the same place on the page.
- **It never logs a value.** What is being typed in an open row isn’t stored: a message says it, and “Recover” brings it back.
- It is a real button, 44 px or more, with a name for screen readers.

- **From a ring, Stats shows that metric alone:** a comparison picked before goes, and the chart groups its days for the
  new range.
- **A ring on a past day** opens the week, month or year of that day by its two dates. The one still running is “This
  week”, “This month” or “This year”.
- **If the value can't be saved,** the Log stays open and says so with Retry (R.4d: the same message as any other save).

- **Back also gives the focus back to the ring.** Going to another day by hand and then forward and back returns to that day.

- **A reload on the Log opens today,** as before, also on a page reached with Back.

## Answering on the Log

Every row ends in a button that says what it does, so nobody has to guess that a number can be pressed.

| How it is measured | Before it is touched | What opens in the row | Answered |
| --- | --- | --- | --- |
| Any typed amount, a time too | + Add | The total in large figures, − and + by the metric’s step, and four quick values. Pressing the figures types it | 7 h 45 and a pencil |
| An amount with two limits, if its maker chose the bar | + Add | The bar, as for a rating | 6.5 km and a pencil |
| Last value kept: weight | 72.8 kg, in quiet text | The same control, on the last value: “Done” keeps it for today, or type a new one | 72.8 kg and a pencil |
| +1: coffee | One pill: the total, and “+1” | “+1” opens nothing: one tap adds one. The total opens the row, to type it or take back | The same pill |
| Yes or no, optional: gym, tidied up | Empty circle | Nothing: one tap is yes, another takes it back | Full circle with ✓ |
| Yes or no, required, “none at all” or that stays blank | Its two words | One button for each word | The word and a pencil |
| Bar: happiness, stress | + Rate | A panel under the row with the number large in the middle, a thick bar, and − and + at its ends. See “An open row” | 7 and a pencil |
| Buttons: ratings of up to 7 values | + Rate | One button per value | 4 and a pencil |
| Levels: sleep quality, alcohol | + Pick | One button per level | OK and a pencil |

- Only one row is open at a time. Opening another closes it. Nothing is stored until “Done”: see “Saving with Done”.
- A bar opens with its handle in the middle and stores nothing until it is touched. “Clear” takes an answer back.
- The question is the metric’s own hint: “How long did you sleep last night?”
- The bar moves with a finger, the mouse or ← and →. The field takes the number keys, and Esc closes the row.
- A row never says that it wasn’t answered: no “not answered yet”, “not rated” or “not logged yet”, no question mark and no dashed edge. A metric with a default simply shows it, in quiet text: No is an empty circle, a +1 shows 0, levels show their first one, a kept value shows itself. A metric with no default, because it is required or its maker chose blank, shows its button and nothing else. Nothing is stored until it is touched, as today.
- The quick values are the metric’s own: the four logged most often in the last 30 days. A new metric has none. Hours and other amounts share one control, because a user who writes “h” as a unit makes a plain amount.

- **One press answers** a tick, two words, “+1”, a button per value and a level. Pressing the chosen one again takes the answer
  back.

- **The button that opens a row** is one part for every metric: grey, with the plus in the main colour. Its words come from how the
  metric is answered. A tick, two words and the “+1” pill have their own.

- **Two words** take a line of their own on a phone, under the name.
- **An average with a limit** says the average and “at most 4 h”, in place of what is left, which nobody can read in an
  average.
- **A mark in place of the numbers** when the day can't be read as the rest: another unit, outside its limits, or not
  readable.
- **The focus goes into the opened box** with a mouse or a pen. With a finger it doesn't, so the keyboard doesn't cover
  the quick values.
- **Times read “7 h 45”** in the rows, and “7 h 45 min” where there is room. Only an axis and the box they are typed in have 7:45.

- **Quick values** go from low to high, and there are none until three different ones were logged.

- **The name of a row is pressed on its own words and their space, and nothing else.** Its press area had a guessed
  height, which covered the bar of an open row from 641 px on. Where its menu opens is in [`design.md`](../design.md), “Menus”.

- **The line under a row's name wraps,** and an open row keeps the room of a second line, so nothing moves as its numbers
  change. The sign and the word of its state are never split.

![Each kind of answer on the Log, before and after answering](answers.jpg)

Sketch: how each metric is answered.

## An open row

Decided 25 December. The closed row stays as it is.

- **An open row is a sunken box** under the top of the row, which doesn’t change (26 Dec, it was a soft gradient of the palette). It is clearly another surface, with a deep inner shadow, and its − and + and its tiles stand out of it. Its controls use the whole width and are 44 px or more. The lines between rows are a little stronger.
- **A rating:** the number large and in the middle, always with the decimals of its step, in figures of one width, in a place that never moves. A thick bar, − and + at its ends, its two ends written, and the goal marked under it when the goal is on the rating itself. With up to 7 values, a button for each, all of the same width.
- **An amount or a time:** its value large, in an outlined field that can be typed in, − and +, the metric’s own quick values in equal parts, and how the goal or limit goes. A new metric has no quick values and no empty place for them. The total of a +1 metric opens the same panel.
- **Levels:** equal tiles, each with a circle that fills as “Levels” in [`charts.md`](charts.md) says, its name and its hint. **Two words:** two large tiles. One press answers and closes.
- **The signs of two words:** ✓ for yes and a dash for no. A check never celebrates a slip: with “none at all” it goes on the answer without it, and the other tile has the metric’s own icon. When the maker wrote two words and there is no goal, a full and an empty circle.
- **“Done” and every main button of a dialog** have no coloured glow; a main button on the page itself keeps its own. In light they keep the main colour. In dark they have a quieter one, with dark words at 4.5:1: `#2692dd`, `#dc6b47`, `#97cfaf` and `#d0d0d0`, for Blue & violet, Coral & indigo, Green & amber and Ink & mint.
- **Everything else a row does stays:** Clear, typing, the keys, Esc, and one row open at a time.

### Its finer points

- **The words of the goal are said once,** in the line under the name, which stays where it was. A typed amount keeps the
  slim bar of its goal in the box, without words. The question of the metric goes in the box, over the number.
- **Nothing in the top of the row moves as it opens.** On a phone “Close” is wider than what it replaces and the line can
  need one more row of text: that room is kept from the start while a number is open.
- **A typed amount keeps its outlined field between − and +,** and the total of a “+1” is a large number without one, as in
  the picture, with “by 1” between − and +. Both keep the usual values.
- **With “none at all”,** every level above the first is drawn in amber in the row, whatever its colour elsewhere.
- **The slim bar of a goal, in an open row of a typed amount, is carved in** as the line of a bar is. In light the sunken box is
  almost the colour of its empty part, so nobody saw where it ended.
- **The mark under a bar** is drawn only when the goal is on the value itself: each day's, an average, or the days that
  reach it. “Stay between” has two. A total, “none at all”, “every N days”, a goal off the bar and a day the goal doesn't
  ask for have none. The number at an end gives way where the goal's words reach it.
- **A typed amount says how its goal goes with the row's own line,** which moves under the slim bar while the row is open,
  so the closed and the open row never say two things. A limit's bar fills with what is used; “stay between” is a point
  along its zone.
- **A bar's number shows a dash** before it is touched, and nothing is stored.
- **The outline of the number's field** is stronger inside an open row: over the panel's light it fell under 3:1.
- **A retired level** the day was logged with keeps its tile, crossed out,
  with “No longer offered” as its hint.
- **The two words keep the order of the closed row,** yes and then no, so nothing changes place when it opens. The picture
  has them the other way round.
- **A limit of days** (“at most 2 days a week”) has a full and an empty circle too: a check would celebrate what it limits.
  With “none at all” and no icon of the metric's own, the slip's tile has a full circle.
- **The chosen tile and the chosen quick value** have a stronger tint than the first idea, 22% in light and 26% in dark, as
  in the picture; 18% in Ink & mint in light, or amber fades on it. Its hint is in the text's colour, because grey fell under 4.5:1 there.
- **Three levels always share a line** where they fit, even on a phone.

![An open row: a rating, a time, levels and two words](session-2/answering.jpg)

![The same on a phone](session-2/answering-phone.jpg)

![An open row since 26 December: a rating, levels, closed without “Done”, and the total of a +1 metric](session-3/open-row.jpg)

## Saving with Done

Decided 26 December. Before, every change was saved 600 ms after it was made.

| What the user does | What happens |
| --- | --- |
| Moves the bar, presses − or +, types, picks a quick value | It shows in the row. Nothing is stored |
| “Done”, Enter or Ctrl+S | It is stored and the row closes. A default or a kept last value is kept |
| Presses outside the row, its name, or its own button, now “Close” with an arrow up; or Esc | The row closes and nothing is stored |
| Opens another row, changes day, presses the ring, or goes to another section | The same, and then what they asked for |
| Presses one level, one of two words, one of a few values, a tick or “+1” | Stored at once |
| “Clear”, shown only when something is stored | Taken back at once, the row closes, and the message offers Undo |

- **If what was closed had a change, a message says it and brings it back:** “6.25 wasn’t saved in Diet · Recover”. “Recover” goes to that day if it is another one, opens the row and puts the number back, still not stored. With no change there is no message.
- A drag that starts inside the row and ends outside doesn’t close it. Scrolling doesn’t either, nor moving the focus with Tab. A press on the message isn’t a press outside.
- “Done” on an empty row closes it and stores nothing. With a stored value that was emptied, it is a Clear.
- Closing the window or the tab with a change in an open row asks first.
- A failed save keeps its message, with Retry, and nothing is lost.
- “Next: …” and the folding of a category follow what is stored, never what is only shown.

### Its finer points

- **Every answer is written at once, one at a time and in the order made,** the taps of “+1” with the rest. The wait of
  600 ms went with the saving of what is being typed.
- **What an open row shows and what is stored are two things.** Its ring and its line follow the number shown. The counts,
  the folding of a category and “Next: …” follow what is stored.
- **A change is another answer than the one the row opened with.** A number moved back to what is stored, or to the
  default it showed, is none, so closing it says nothing. An emptied number closed without “Done” says “7 h wasn't
  cleared in Sleep”, and with “Done” it is a Clear, with Undo.
- **“Recover”** gives way as “Next” does: a list that hides the metric goes to “All”, and a folded category opens. If the
  metric was archived or measures another way since, it says it can't and changes nothing.
- **Undo of “Clear” brings back the rows it took,** taps with their times, so the repository has `clearValue` and
  `undoClear`. It is refused, with why, once that day has another answer.
- **A press outside is a click,** so scrolling, Tab and a drag that starts in the row close nothing. The message bar and a
  failed save with its Retry don't count as outside. The rows tried in the creator close by their own button, their name or
  Esc, not by a press elsewhere in the dialog.
- **Ctrl+S is “Done”** from anywhere on the Log. In the creator's preview only from inside its row.

## “+1” is one pill with two numbers

On the left the day’s total. On the right, a raised piece with what one press adds, in the metric’s own step (“+1”, “+0.25”). Nothing else stands beside them. The unit is in the open row and for a screen reader; a time keeps its form.

- **The total opens the row:** a large number that can be typed, − and + by the metric’s step, “Clear” and “Done”.
- **Taking back a press too many is: the total, −, Done.** When the new total is what is left after taking back the newest taps, those taps are undone, so the others keep their times. Any other total is stored as a correction.
- Twenty quick presses are still twenty, in order. The saving circle shows in the raised piece only after 0.4 s, without changing its width. At the highest value the piece is off and says why.
- Two tokens per look, with text on them at 4.5:1. These are where they start:

| Palette | Light: total | Light: +1 | Dark: total | Dark: +1 |
| --- | --- | --- | --- | --- |
| Blue & violet | `#d2e5fe` | `#8ebdfd` | `#0f304a` | `#08659f` |
| Coral & indigo | `#ffd9d0` | `#fe9d87` | `#472217` | `#984329` |
| Green & amber | `#c6efd0` | `#77d293` | `#0b3723` | `#017349` |
| Ink & mint | `#baf1e1` | `#4ed4b6` | `#02372c` | `#05715c` |

![“+1” in the four palettes, light and dark](session-3/plus-one.jpg)

## Yes or no: one tap means yes

“Yes, I went to the gym today.” “Yes, I tidied my room today.” A tap says yes, and a day without a tap counts as no once it is over. The app never stores that no: it works it out, as it does today.

- **It explains itself.** Under the first yes or no a user creates, and in the card of that answer in the creator: “Tap when you did it. A day you don’t tap counts as no.”
- **Required keeps two answers.** It has no default, so the app has to know a “no” from a blank to list the day under days to fill in.
- **“None at all” keeps two answers too.** With sugary drinks, a ✓ would celebrate a slip.
- **One that stays blank keeps two answers too** (26 Dec, it was: no blank). With one tap, a “no” couldn’t be told from a blank. It is a choice of the creator; a new yes or no starts by counting as “no”. A forgotten yes can be added on any past day. When its maker wrote words of their own for both answers, such as “Office” and “Home”, both show as buttons, because an empty circle wouldn’t say “Home”.

## The streak

The streak counts the days you opened the app and logged at least one thing. It rewards the habit of coming back: once you have logged one thing, the rest is easy.

- The first thing logged on a day closes that day’s circle with ✓. A second or a tenth changes nothing, and there is no “2 more to go”.
- Any answer counts: a value, a +1, a yes, or a “no” pressed on purpose. Only opening the app, or skipping something, doesn’t.
- The day is the user’s day, which starts at 4:00 for everyone, like every day in the app. Logging at 1:00 still counts for the day before.
- It has to be that day’s log, on that same day. Past days can always be filled in, but doing it counts for no day: the streak builds a daily habit, not a pile of catching up.
- After a day away it starts again at 1 and shows the best one. It never warns and never blames.
- Its line says “Days you logged something”. “Days fully logged in a row” stays as a record in Stats, and each goal keeps its own streak.

- **A trip or an illness:** a day with everything paused neither adds to the streak nor breaks it. It has the pause sign in the
  streak's week.
- **It counts from the first day with this version.** Undoing the only thing logged today takes that day out of it.

- **Deleting a metric, or the whole of a past day, never changes the logging streak.** Deleting all of today does,
  while it is still today.

## The bar

The same bar serves every metric that uses one.

| Piece | Value |
| --- | --- |
| Line | 14 px high, fully round; the track colour, filled with the main colour up to the handle (25 Dec, it was 4 px) |
| Handle | Small and solid, in the main colour with a white ring, inside its 48 px to press (26 Dec, it was a 32 px circle) |
| Ends | The lowest and highest value under each end, 12 px, quiet text, with the unit if there is one. The goal, if it is on the rating itself, is a line across the bar, with its words between them |
| Width | The whole panel, with − and + at its ends, one step each. Pressing the number types it |
| Touch area | 48 px high, though the line is thin |
| Before it is touched | Grey handle in the middle, no fill |
| Keyboard focus | A 2 px outline round the handle; ← and → move one step |

- **No average on it.** The average stays in the row’s second line.
- The value shows large above it and changes while the handle moves. “Done” saves it and closes the row.
- The handle stops at each step of the metric.

**In the creator,** “Limits and step” has the lowest, the highest and the step, then “How it looks on the Log”: **Bar**, **Number** (typed, or − and +) or **Buttons** (up to 7 values). An amount with a lowest and a highest limit can choose Bar or Number too.

- One choice comes already picked. For a rating: Buttons up to 7 values, Bar from 8 to 41, Number above that. For an amount: Number.
- Changing it later only changes how the question looks. No logged value and no goal changes.

- **It starts there by itself too:** up to 41 values, because the templates Mood, Energy and Stress have 37 (1 to 10 in steps of
  0.25).

- **Picking the choice that comes already picked stores nothing.** A rating from 1 to 5 later made 0 to 10 then starts
  with the bar, as any rating of that size does.
- **A choice that no longer fits** is drawn as the automatic one, and goes when the metric is saved. An example: an
  amount on a bar that loses its upper limit.
- **The question isn't shown where there is only one way:** an amount without both limits, a +1, a yes/no and levels.
- **A rating answered with a number** moves what is typed onto its nearest step, because it accepts no other value.

- **It is drawn in two parts:** the line under the browser's own control and the handle above it, so the goal is a
  line that crosses the bar and still goes behind the handle, as in `open-row.jpg`. The handle is 24 px and solid, with its
  ring; a finger still has 48 px.

## Metrics without a goal

Each has a small drawing in the same 44 px place where others have a ring. They use the main colour only: without a goal there is no good or bad, so there is no green or red.

| How it is measured | Drawing | Second line of the row |
| --- | --- | --- |
| Rating, hours, weight | Curve | Average, and the change from the 7 days before |
| Kilometres, cups, +1 | Seven dots, bigger with the amount (it was: bars) | Total or average of 7 days |
| Yes or no | Seven dots: a big one is yes, a tiny one is no | Days out of 7 |
| Levels | Seven circles, filled as “Levels” in [`charts.md`](charts.md) says (it was: stairs) | Days at the best level |

![The small drawing for each way of measuring a metric](small-drawings.jpg)

Sketch: the drawing for each kind of metric.

**Their scale is the lowest and the highest value of the last 90 days,** not those of the week, so a calm week looks calm. A day with no value is joined with dots.

![The same seven days with the scale of the week and with the one of 90 days](session-2/log-small-drawings.jpg)

- **A metric without a goal keeps its icon,** above its small drawing. With no icon the drawing has the whole place. One with no
  day to draw yet has its icon alone, in the middle.

- **The Log's small drawings with an amount** go from 0 to the most of the last 90 days. A curve goes from the lowest to the
  highest of them, and 90 days with one value are a level line in the middle.

## Still open

- Does a long streak get one day of grace a month? The proposal: no, start with the plain rule and look at it after real use.
- **The Log is still long on a phone.** 17 metrics take about 1,900 px, a little over two screens. Folding a finished category
  helps as the day goes on, but not in the morning.
