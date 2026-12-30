# Year goals: the second side of Timeline

How the year goals look and behave. How they work, every rule of them, is in [`year-goals.md`](../year-goals.md), and this file never
changes one, but for the order of a checklist (below). The pictures and their sketches are in [`goals/`](goals/README.md): the text wins
over them. **Every name, unit, number and goal in a picture is an example.** Decided with the user on 28 to 30 December 2026. What was
decided when it was compared with the code, on the 30th, is already in it.

## The section

- **Timeline has two sides,** with a switch at the top: “Events” (`milestone`) and “Goals” (`flag`). The section keeps its name and its
  button on the bar.
- **Beside the title:** the switch, the search and “New goal”. On a phone the switch has a line of its own, and “New goal” is its plus.
- The section opens on the side that was last open while the app runs, first Events. The side, and the goal that is open, are in the
  address (`#timeline&side=goals&goal=…`). A press on the switch isn't a step for Back; opening a goal is, and Back closes it.
- **One row of tags,** only those that some goal has, “All” first, as on the other side. Each side keeps its own choice and its own search.
  The search looks in the names, the “why”, the items and the notes. Nothing found says so in one line.
- **Active goals first,** as cards: three columns from 1000 px wide, two down to 641 px, one on a phone. The heading says how they go: “Active · 6 goals ·
  4 going well, 1 behind”. Only what is judged is counted there, far behind as behind, and a phone says only how many there are.
- **A goal that has just been reached stays where it was,** as a card with its button, until the user goes to the other side or another section, or a new day begins. Meanwhile it
  isn't among the reached ones too, nor counted in the heading. After that it is in Reached, and it is written in from the goal, open.
- **Then the other three groups,** each in one card, and not there while it is empty:
  - **Out of time** (`hourglass`): a line for each, with its two buttons.
  - **Reached** (`trophy`): the last three, by year, and “See all 14”, which opens the rest in place, a heading for each year, and turns into “See fewer”. Under its name, how it ended; for one of yes or no, the words of
    “I did it” if they aren't its name.
  - **Abandoned** (`circle-pause`): folded to one line, with how many.
- The order inside each group is `goals/groups.ts`'s. From 1000 px, Out of time and Abandoned stand beside Reached.
- **With no goal at all:** `flag`, “Where do you want to get to?”, one sentence and “Create my first goal”. No made-up goals. With no active one but some
  in the other groups, one line and the button.

![The goals side on a laptop](goals/laptop.jpg)

![The same on a phone, in light and in dark](goals/phone.jpg)

## A card

From the top: its icon in a circle in its colour, the name, whole, on as many lines as it needs, its tag under it, and “⋯”; the number; the drawing; how it is
going; and, at the foot, its last day and the button that writes in it.

- **Pressing the card anywhere else opens the goal.** Its name is the button that a keyboard and a screen reader find.
- **Its colour** is the one of its own if the user chose it, else its tag's, else grey. It is only for the icon and the dot. The drawing uses the palette.
- **The foot** says “Until 31 Dec”, with the year when it isn't this one, or “Until I reach it”.

| Kind        | The number                    | The drawing                                                                                                        | The button           |
| ----------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------- |
| Sum         | **7** of 12 books             | One piece for each, up to 16 in all; past that, or with decimals or a time, a bar                                  | “+1”, or “Add”       |
| Value       | **77.6 kg**, 2.6 kg to go     | A bar from where it starts to the number, with a point on it, and both ends written. With no start, only the words | “Write”              |
| Average     | **8.2** on average, 4 results | A line with a dot for each result and a mark at the number. It fits the results and the number, whatever they are  | “Result”             |
| Checklist   | **3** of 5                    | As a sum                                                                                                           | The items themselves |
| Done or not | “Not yet”                     | None: never a percentage                                                                                           | “I did it!”          |

- **“+1” or “Add”.** A sum has “+1” when its number is whole, up to 100, and has no decimals and no time. Any other has “Add”.
- **On a bar, a dark mark** says where it would be by now: what `pace.asked` says. Pieces have no mark. Before anything is judged there is none.
- **Past the number,** the pieces that are extra are green, and a bar stays full; the number says it: **14** of 12 books.

### How it is going

A sign in the colour of the goal's state, the word in text colour, and a quiet part. The signs and the colours are the ring's, never a new one.

| State                                 | What it says                                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Going well                            | `arrow-up` “Going well · 1 a month”: what is left, by the parts that are left. A value: “· written on 10 July”, the day it is judged on |
| Behind                                | `arrow-down` “Behind · by now it would be 2,500 €”                                                                                         |
| Far behind                            | `chevrons-down` “Far behind · 7 to go in 3 months”                                                                                        |
| An average                            | “On target for now” or “Off target for now”, “· decided on the last day”                                                                  |
| Nothing judged yet                    | `hourglass` “Just started”, in quiet text                                                                                                 |
| Not started                           | `calendar-days` “Starts on 1 January”, with the year when it is a year away or more, and no button                                        |
| No last day, or a value at some point | Its percentage alone, “43%, at your own pace”, when it has one                                                                            |
| Reached                               | `circle-check` “Reached · on 2 October”, and at the foot “You can go on until 31 Dec”, with its button                                    |

**No goal is ever called failed, in any language.**

### How numbers and words are said

- **What it takes from now on is rounded up,** so whoever does it gets there. Under one a month it says what is left and the time instead: “3 to go in 8 months”.
- **A percentage is rounded down:** 99.9% never says 100%. An average that doesn't meet its number never looks as if it did: 7.996 is “7.99”.
- **The unit goes after the number,** money too, as in the metrics: it is only what the user typed.
- **A checklist has no unit:** “3 of 5”, never “3 of 5 dishes”. “9 to go” stands over its items.
- **No sentence depends on what the user wrote:** “1 a month”, never “one a month” or “one book a month”, which change with the gender of the word in Spanish. An average has results, never marks: its button is “Result”.
- **In Spanish** a goal is “Lograda”, “Va bien”, “Atrasada”, “Muy atrasada”, “Fuera de plazo” or “Abandonada”, and its event says “Meta lograda”. Never “alcanzada” nor “por detrás”, which are the metrics' words.

![The same card at each moment](goals/states.jpg)

### Writing in a goal

A goal is written in as a metric is on the Log: the same parts, shadows and movement, and the same “Done”.

- **A card is always closed.** Its button opens the box right under it, in the card, which slides in (300 ms); the button turns into “Close” with its
  chevron up. **One at a time in the whole page:** opening another one closes it. The button that was pressed stays where it was, and the cards beside
  it keep their height. A box with no room under it brings itself into view, and when a press outside closes one, what was pressed stays under the finger.
- **What is typed or pressed only shows, until “Done” or Enter.** Closing it any other way stores nothing, and a message brings it back with “Recover”.
- **The box:** − and + round a large number that can be typed; the user's own usual amounts, up to four, once they wrote three different ones, from everything written in the goal; the day, today at first,
  and an optional note; “Done”; and, under it, what will happen: “You will have 2,350 €”, “The average will go from 8.2 to 8.06”, “2.1 kg to go”.
  That sentence comes from `yearGoalEffect`, never from the page.
- **What − and + move:** a sum, 1, also with decimals, or the least it can hold when its number is below 1. A time, one second or one minute. A value and an average look at the numbers in use, never at the decimals the goal
  admits: 1 while the one it starts from, the one wanted and all that was written are whole, and 0.1 once any of them has decimals. So pull-ups go one by one with nothing to choose, and a weight with 77.6 goes by 0.1. Anything finer is typed.
- **No number is shown with zeros it wasn't written with:** 82 is “82”, never “82.000”, whatever decimals the goal admits.
- **What it starts from:** a value, the last one, in quiet text, and “Done” without touching it writes it again for today. A result and an amount, nothing: − and + go from the last
  result, or from 0. A time typed as one number is in its larger unit: 25 is 25:00.
- **A sum with “Add” has two choices on top,** “Add” and “Take away”.
- **“+1” is one press,** stored at once, and twenty quick ones are twenty. A message says “8 of 12 books” with Undo, which takes the last press back.
- **The total beside “+1” opens the box too,** on the total. Less takes back what was written last, and says which: “Norway, 14 Jun, goes”. More is written as one entry, and then the
  day and the note show. All of it is one save. What was written last is what was *typed* last, whatever its day. What was taken away is skipped, the last of them may be left smaller, and the total never goes below 0. Undo brings back exactly those.
- **“I did it!”** opens the same place: the day, today at first; “This is how your Timeline will say it”, with the goal's name, to change; and the button. With the goal's switch off, only the day.
- **When a change takes a goal back under its number** (`asksEvent`), the app asks before saving whether its event stays on the Timeline: “Keep it” or “Take it off”. Closing the question saves nothing, and the box stays as it was.
  The Undo in the message of what reached it doesn't ask: it leaves everything as it was, the event too.
- **Out of time, what was done within the term can still be written,** from the goal, open. The day starts on the last one of the term, and “+1” is “Add” there.

![The boxes, closed and open](goals/add.jpg)

![Taking back one that was added by mistake](goals/total.jpg)

### A checklist

- **Always in alphabetical order,** wherever its items show, so that none looks more important than another. In the page's language, accents and capitals aside, and with
  numbers as numbers: “Chapter 2” before “Chapter 10”. The user never orders them, and there is no handle.
- **The card shows only what is missing,** the first five, each a button with an empty tick. One that is pressed is ticked today, at once: it goes, the next one takes its place, and a message says
  “Dublin, done today” with Undo.
- **After them there is always the way to the rest:**

| What is missing | What is done | The last button                                                    |
| --------------- | ------------ | ------------------------------------------------------------------ |
| More than 5     | Any          | “See all · 12”                                                     |
| 1 to 5          | Some         | “See what's done · 8”                                              |
| 1 to 5          | None         | None: all of it is in view                                         |
| None            | All          | The names in one quiet line, cut at two, and “See what's done · 5” |

- Both open the goal, on its list. “See what's done” opens it already moved down to that part.
- **In the goal, the list has two parts:** first “To go 9”, then “Done 3”, each with its day and its note. A part with nothing isn't there. It scrolls inside the sheet.
  A press ticks or unticks. **What is ticked stays in its place until the goal is closed,** so that a second press never falls on another one.
- **An item that is done has a pen** (`square-pen`), which opens its day and its note right there, as an entry of “What you wrote”.
- **Out of time, a press on an item that isn't done doesn't tick it at once:** it opens its day, the last one of the term at first, and its note, and “Done” saves it. A press by mistake never reaches a goal that is over.
- With “5 of these 8”, the number asked for is on the card, and the items to tick stay after it is reached.
- **The words never depend on what the items are:** “See all · 12”, never “See the 12 cities”.

![A checklist of five](goals/checklist.jpg)

![A checklist of twelve, step by step](goals/long-checklist.jpg)

## The goal, open

A sheet, as every other: in the middle on a laptop, from the bottom edge on a phone. It opens from its card, from the Log's notice and from its event.
**One sheet at a time:** what the goal opens (Edit, History, more time) closes it first, and what a form opens to choose from is a second page of its own sheet, with the arrow back.
**Back closes the goal,** and with a question, the calendar or its second page over it, only that. Opened from the Log's notice, Back returns to the Log, and the ✕ and Escape leave it on
Timeline. The goal is in the address, so a reload comes back to it.

- **From the top:** icon, name, tag and close; the number, large, with its percentage; the drawing; how it is going, and what it takes from now on: “5 and a half months to go. With 520 € a month you get
  there”; the button that writes in it, **closed at first too**, beside until when; the “why”, if there is one, in quiet text. **Nothing is said twice:** where its state says what it takes
  (“1 a month”) or how much is left, the next line only says how long there is.
- **“Month by month”,** for a sum and a checklist: capsules, as Stats draws amounts, on `addedByMonth`. A month with nothing is a dot, never a gap. A long term scrolls or groups by year,
  as the chart parts do. Months while they fit, and then years; the months still to come have their letter, and an abandoned goal ends where it was left. A press on one says what it was.
- **A value** has a small line of its values with the number to reach, and an **average** its line of dots, larger.
- **“What you wrote”:** its entries, the latest first: the day, the note and the amount. A press on one opens it in place to change its day, amount or note, or to delete it, with Undo. A long one starts
  with the last ten and “See all · 28”, a second page. **“I did it”** is one of them too, to change its day and its words or to take it back.
- **A checklist** has its list in that place, before its months: it is what “See all” opened it for.
- **What is saved in it is said in it,** over its content: the page's own message would be behind.
- **At the foot,** “Edit” and “⋯”.
- **Opening a goal is what checks it** (`seeYearGoal`).

![A goal open](goals/open.jpg)

## Making a goal

“New goal”, beside the search, opens it, and so does the button of a page with no goals (“Create my first goal”) or with no active ones. It is
the metric creator's frame: the same size from step to step, its bar of steps, “Back” and “Next”, and it asks before closing with something typed. Four steps: Name, Measure, Date, Save.

1. **Name.** “What do you want to achieve?”, the name, and one tag: four offered, the ones the user has most, then the first of the other groups, and “See all 28”, which opens the tags. Below, “Or start with an idea”: six, each with its kind,
   its icon and its tag, and **never a number or a unit of ours**. Save up (a sum, Money), Run a race (done or not, Sport), Visit places (a checklist, Travel), Reach a weight (a value, Body), Learn a language (done or not, Languages), Get
   a good mark (an average, Study). An idea fills the form and goes on to the next step. The name stays the user's to change, and one they had already written is kept. A second press on the tag
   leaves the goal with none.
2. **Measure.** “How will you know you got there?”: five cards, each with its small drawing: Add up to a number, Reach a value, An average, A list, Yes or no. The chosen one's fields are under them. At the end, “This can't be changed later. The number, the date and the tag can.”
   - A sum: the number and its unit. “Decimals and time”, folded, has the rest. An average has its unit in there too.
   - **What the user never chose, the app sets by itself.** A number typed as a time makes the goal one: “24:30” is minutes and seconds in a value or an average, and “100 h”, hours. The decimals are those that were typed; a value has
     3 and an average 2 until others are chosen, since what is written later may need them.
   - A value: now, wanted and the unit; “End with that value” or “Reach it once”. Which way is good comes from the two numbers. With “Reach it once”, now is optional, and without it the app asks which way.
   - An average: the average wanted, and “Better when higher” or “Better when lower”.
   - A list: a field for each item, “Add another”, a ✕ on each, and Enter goes on to the next one. Pasting several lines makes an item of each. “All of them” or “Only some”, with how many. While it is written it keeps the order it was written in, and says
     that it will be in alphabetical order.
   - Yes or no: nothing to fill in, and one sentence.
   - What is typed in one card is still there after looking at another, and a new one starts with nothing said to be wrong.
   - **The lines to choose one from** are the app's own `Options`, with their grey outline.
3. **Date.** “When does it end?”: a day, with “In 3 months”, “In 6 months”, “End of 2027” and “Until I reach it”, which an average and a value at the end don't have. “Starts today”, with “Change”, also to a day that is over. “Shall we remind you?”: No, Half, Thirds, Quarters, with a line that shows the
   days, with their year when it isn't the first day's. Those already over are quiet, and it says that they won't remind. Not there for yes or no, nor without a last day. The months count from the first day,
   or from today once that is over, and with less than 3 months of the year left, the end on offer is the next year's. At the end, what it takes: “To get there: 1 a month”.
4. **Save.** “This is how it will look”: the real card, on made-up progress, which can be tried and stores nothing: a third of the way there with a third of its term gone, and under it what to press (“An example with 4 books. Press +1 to
   try it.”). It has no “⋯”. Eight icons, and the rest behind the arrow. The chosen one fits the name (`likelyIcons`), or is the idea's, or fits the tag; with none of them there is no icon. “Why do you want it?”, optional. The switch “Add it to the Timeline when I reach it”, on.

**What is missing or wrong is said at its field** once “Next” is pressed, with the focus on the first one. The last step says what is wrong in the others, with the way there.

After it is made, the page goes to its card, and a message offers Undo, which is refused, saying why, once something was written in the goal. A search or a tag that would hide it is let go.

![The four steps](goals/creator.jpg)

![The Measure step, for the other four kinds](goals/creator-kinds.jpg)

## The tags

One sheet for events and goals, “The same ones for your events and your goals”: a search, the 28 in their six groups, each with its dot, and the user's own in a last group, “Yours”. An event can have several, and a goal one.

- **What is searched and isn't there can be made:** “Create ‘Garden’”, with a colour of the eight, or grey, under what the search did find. It is chosen as it is made, and Enter makes it when nothing else was found. The search finds a built-in one by its name in either language, as neither can be another's.
- **One of the user's own has a “⋯”:** Name and colour, on a page of its own, and Delete, at once with Undo. The message says from how many events and goals it came off, and Undo puts it back on them. Each has its own dot, as the group has no colour.
- **An event has several,** and its sheet stays open while they are chosen. **A goal has one:** choosing it goes back, and a second press on it leaves the goal with none.
- The event's form shows the ones it has and “Choose tags”, which opens the sheet over the form's panel, or as the next page where the form is a sheet already.

![The 28 tags](goals/tags.jpg)

## Changing a goal, and its end

- **“⋯” of an active goal:** Edit, History, Abandon. **Out of time:** Edit, Give it more time, Do it again, History, Abandon. **Reached:** See it on the Timeline (while its event is there), Do it again, Edit, History, Delete…. **Abandoned:** Take it up again, History, Delete….
  One function decides them, wherever the menu opens.
- **Edit** is one card, as a metric's: Name, Number, Dates, Reminders, Tag, icon and colour, Why and Timeline, each with what it holds now (of a long why, its first three lines), and each opening only that part. A checklist has its items in place of the number. A last line says how it is measured, and that it doesn't change.
  “Number” says the least it can be: “12 books · 7 so far, 8 at least”. One “Save” at the end. What is refused says why at its field.
  A reached goal keeps its number and its days: their lines don't open, and one line says so. In a number's part only its unit and decimals can still change. In its items, one that is done has a green check in the place of ✕. The name of the goal is read whole in the title, on two lines when it needs them.
- **Nothing is only behind a “⋯”:** a goal, open, has Edit beside it; out of time also Give it more time, and reached also Do it again; an abandoned one, Take it up again and Delete. Under the lines of the card that edits stands the rest of the menu, as buttons. Whatever opens closes the open goal first, and what is done at once leaves it open.
- **After Save,** the goal comes into view with the focus on it, and every goal is shown again if the search or the tags would hide it. Closing the card with something changed asks first; so does going on to the History, Abandon or Delete.
- **History** is a metric's sheet: each change with its day, before and after in words, and Undo, which says first what it will do, or why it can't be. What was written in the goal isn't there, and a line says so.
- **Abandon** and **Take it up again** are done at once, with Undo and the focus on it. One taken up when its term is over says how it is now: “Its last day is over”, or “and it is reached”.
- **Out of time,** each line says how far it got, without a party and without a reproach: “Got to 8 of 10 · ended on 30 June”, with “Give it more time” and “Do it again”. One of yes or no asks: “Ended on 30 June. Did you do it?”, with “Yes, I did” and “Give it more time”. “Yes, I did” opens the goal with its box, to say the day and the words of its event.
- **More time** is a small sheet: the new last day, “One more month”, “3 more months”, “End of the year”, and what is kept: “you keep the 8”. The months count from today, and it starts on one more; the end of the year is the next one's once this one's is nearer than a month.
  What is counted one by one says only its number, a sum of anything else its unit too (“you keep 2,150 €”), and a value or an average “you keep what you wrote”. The message has Undo.
- **Do it again** opens the Date step alone, with the number, and the start of a value when it needs one. A list of which only some are asked for has how many. The last day is still to choose, and a value starts from the last one written: past the number, a line asks for another number or another start.
  It says that it is a new goal, and that the one before stays as it is. The unit is said and not asked.
- **See it on the Timeline** goes to its event, which takes the focus, and shows every event if the search or the tags would hide it.
- **Delete** asks one question, without typing the name, and says that it can be restored for 7 days and that its event stays. Deleted goals are in Settings, on the screen of the deleted ones, with Restore and the day they are erased, in a card of their own after the metrics.

![The menus, and more time](goals/menus.jpg)

![Editing, no goals yet, and a reached goal among the events](goals/edit-empty-timeline.jpg)

## On the Log

- **The goals that wait join the notice that is already there:** “2 days to fill in and 2 goals”, or only the goals. The days and the goals are counted apart, and goals never count for the streak nor for the days to fill in.
- **Open, the goals come first,** a card for each: “Check your goal”, its name, “4 of 12 · going well”; or “The time is up. Did you do it?” for yes or no; “The time is up. Got to 8 of 10”; “The time is up. See how it ended” when it was reached at its end.
- **With only goals** the notice says “2 goals to check”, with `flag`, and there is no line about the days. A goal with nothing written says so, and one of yes or no, until when: “Not yet · until 31 Dec”. Of a value or an average that ended, its number too: “Goal 75 kg · ended on 30 June”.
- A press opens the goal in Timeline. That checks it, with no other button, and Back returns to the Log, to the same place: the list open, and the focus on the notice, since the goal isn't on it any more. ✕ stays in Timeline.

![The notice, closed and open](goals/log.jpg)

## A reached goal

- **On the Timeline** its event looks like the others, with “Goal reached” over its words. Where the line of dots is drawn beside the events, it has `trophy` in green in the place of its dot. While the goal exists, a line says how it went, “In 5 months. You ended with 340”: it is drawn, never stored. The number is only there when it is past the one asked for, and while the term goes on it says “You are at 340 km now”. Deleted, the goal takes that line with it, and the event stays. Its menu has “See the goal” too, which opens it over the events.
- **It is celebrated:** a sheet with the goal's icon in a full green ring, “Goal reached”, its name (or the words of “I did it”), how long it took, “It is on your Timeline, today” with “See”, and “Great!”. With the switch off, the line of the Timeline isn't there. Over it, confetti.
  - Under its name, what was done and how long it took, and how long before its day: “12 books in 10 months, 2 before your day”. On its last day or past it, with no last day, and for what its end decides, only the first part. Of a goal of yes or no, since when: “It was your goal since March”.
  - Under its button, while there is still something to add and time for it: “You can go on adding until 31 December.”
- **The confetti:** 70 pieces, dots, capsules and rings, as the app's own drawings, in the palette's main and second colours, a lighter one of each, and gold. They burst from behind the ring, fall and go in 1.9 seconds. It is our own code: no library.
- **When:** something the user does makes the goal reached. An entry of the box, a tick and “I did it” open it at once. **After “+1” it waits 400 ms since the last press,** so every press counts and none falls on the
  sheet; meanwhile the last piece fills. Undo in that time, and there is none. With another sheet, a box or a question open, it waits until that closes. In another section, it opens there. What is reached because its term ended is celebrated when it is opened from the Log's notice or from its line for the first time, never by itself as the app starts.
- **When not:** an Undo, a restore, an import, the demo as it is made, or the second time in the same session that the same goal is reached. Nothing is stored for this.
- **It never holds the user up.** “Great!”, Esc, Back and a press outside work from the first frame. Under “reduce motion” there is no confetti, only the sheet. A screen reader hears “Goal reached” and the name, and never the pieces.
- It never stands over another sheet: the goal's own closes first. Closed, the focus goes back to what was pressed, or else to the goal's card or line, brought into view. The message of what was saved waits behind it with its Undo, and its time doesn't run.

![Reaching a goal, in light and in dark](goals/reached.jpg)

## The numbers the app chooses here

Each has its line in [`app-numbers.md`](../app-numbers.md), with the user's word.

| Number              | What it decides                                                           |
| ------------------- | ------------------------------------------------------------------------- |
| 5                   | The items in view on a card                                               |
| 16                  | The most pieces of a drawing; past it, a bar                              |
| 100                 | The largest number with “+1”                                              |
| 3                   | The reached goals in view                                                 |
| 10                  | The entries in view in a goal, before “See all”                           |
| 4                   | The tags offered in the creator                                           |
| 3 and 6 months      | The last days offered as a goal is made, with the end of the year         |
| 1 and 3 months      | The new last days offered out of time, with the end of the year           |
| 3 and 2 decimals    | Those of a value and of an average while the user chooses none            |
| 4, once 3 differ    | The usual amounts of a sum, from everything written in it                 |
| 1, 0.1, 1 s, 1 min  | What − and + move in the box                                              |
| 400 ms              | How long the celebration waits after the last “+1”                        |
| 70 pieces, 1.9 s    | The confetti                                                              |

## Later, and not built here

The badges by tag and year, the summary of the year, a goal that reads a metric, and other celebrations (Phase 8), which will use this same confetti.
