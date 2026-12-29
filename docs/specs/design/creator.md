# The creator, the card that edits, History, deleting and pausing

What each step asks, and every rule of a metric, is in [`metric-creator.md`](../metric-creator.md). This is how it looks and
behaves.

## The creator, and the card that edits

- **The frame:** the name and ✕ above; four bars with the step’s words under them, and a step already reached can be pressed; the page’s colour behind white cards; “Back” and the main button always in view at the foot. On a phone it fills the screen.
- **Name:** one field that searches the templates and names a metric of your own. The templates are cards in two columns by group, pressed whole. With something typed, the main button is “Create “Guitar””.
- **Answer:** four cards, two by two, each with a small still drawing. The details of the chosen one open in one card under them. “Try it” is the real row of the Log and stores nothing. Limits, step and the words at the ends are behind “Limits and step”, which opens by itself when something in it is wrong.
- **Goal:** five cards say what the person wants, and one sentence says how. See “Goals” in [`metric-creator.md`](../metric-creator.md).
- **Save:** the preview, “What if you log nothing one day?”, how it looks (category and icon), Important, and “Colour, first day and more”. Eight icons are in view: the chosen one, then those whose words match the name, then the list’s own order.
- **Editing is a card,** with a line each for the name, the answer, the goal, a day with nothing logged, the category with its icon and colour, and the rest. A line opens that part alone. A changed line shows before and after, and the button counts them: “Save 2 changes”.

![The steps Name and Answer](session-3b/creator-name-answer.jpg)

![The Goal step: five cards, four ways to count](session-3b/creator-goal.jpg)

![The Save step, and the card that edits a metric](session-3b/creator-save-edit.jpg)

## The frame, Name and Answer

- **The window keeps one size from step to step,** 560 by 840 px or what the screen has, so “Back” and the main button never
  move. The list of templates scrolls inside it.
- **On Name with nothing typed there is no main button,** as in the picture: only what to do. Enter there says that a name is
  missing.
- **What is already yours comes before the templates,** and its card says what the press does: “Open it”, “Archived: use it
  again”, “Deleted: restore it”.
- **A template's icon has the colour of its group:** your own category's if you have one, else blue, violet, green and
  orange.
- **A rating's range is in view in words,** “From 0 to 10, in steps of 0.25”, because its numbers are behind “Limits and
  step”.
- **“Limits and step” can't be closed while something in it is wrong,** and it doesn't close by itself once it is right.
- **The row to try starts closed,** as on the Log. If it is open and the answer changes, the new one is open too. While what
  is typed doesn't make a metric yet, it shows that answer as it starts.
- **With no goal and no icon, the row to try has only the name,** as on the Log, and not “No goal yet” as in the picture.
- **“How you log it” is two buttons:** “Type the number” and “+1 button”. History uses the same words now, and “Yes or no”
  is written the same way everywhere.
- **The hints under Unit and Levels are shorter.** The examples of a unit are inside its box.

## The goal's form

- **What each box holds is kept for what it means:** an amount a day, an amount a week, a month or a year, a number of
  days a week or a month, and an ideal with its card, since it is beyond the goal in its direction. A new meaning starts
  empty (3, for a number of days), and going back finds what was typed. Before, a change of meaning deleted it.
- **The period and “or more” or “or less” come back too.** A year is no period for a number of days: it shows a week, and
  the year waits.
- **Another answer finds the goal it was left with.** An answer that can't have the goal has none, as before.
- **“A day counts with…” starts as the good days for “Get to”, and as the bad ones for “Stay under”,** by which way is good
  when the user chose it: “at least 4 days with 1 or less” and “at most 2 days with 3 or more” for a coffee. Until then,
  “or more”.
- **A metric that says neither way is good keeps saying it** when its goal goes away and back.
- **A goal only a file can bring** (a range in total, on average or by days; an ideal beside a yes; one that is no level's
  place) stays exactly as it came, on a new range of its rating too, until a card is chosen.
- **A goal on a level that isn't offered any more stays on it** while something else changes. Before, any change moved it
  to the second level.

## The goal's look

- **“How it will look on your Log” is the Log's own ring and line,** not a drawing of them: any change there shows here
  too. The day is a made-up Thursday, in the middle of its week, month and year, with the goal going well: “2 of 4 days,
  going well”. A goal every N days is around today, because its line says a date.
- **It takes the place of the example each kind of goal had.** While something is missing it says so: “Fill in what's missing
  to see it”.
- **A yes or no starts at “Some days a week or month”** when “Get to” is chosen, with every day, set weekdays and every N days
  in the same list.
- **On a phone the cards are only their names,** as in the picture, and “How it is counted” isn't written over its buttons
  (a screen reader still says it). Where a name wouldn't fit whole, the cards go one under the other.
- **“or more” and “or less” go to the next line** on a phone when the sentence is long: a list is as wide as its words.

## A day with nothing logged

- **It is worked out from the form,** never copied into it: what was picked by hand, else what the answer and the goal
  start it at, else what the metric already had. So nothing changes an existing metric but its user, and what was picked
  comes back with the answer that offers it.
- **An existing metric changed to “none at all”** becomes required, unless another choice was picked in the same edit. One
  that had that goal already keeps its rule.
- **Under “Required” the other choice stays as it was,** except “Repeats the last value”, whose chart would go on joining
  the days. With “Required” taken away, the user picks again.
- **A week still asks for its days:** with “3 days a week”, a blank day isn't a day done, and a week with fewer than three
  is missed, as with any other metric that stays blank.
- **History says it in one line,** with the number a default counts as in the same words. When only the choice kept under
  “Required” differs, it says nothing.
- **The demo's Journal entry stays blank,** so the demo still shows every kind of day with nothing logged. Its days in a row
  now go over the days nothing was logged on: 8, where a “no” that nobody gave used to end them at 6. No other record of
  the demo changed.
- **A group of choices is a part of its own** (`Options` in `parts/choices.tsx`): one of a few, each with its name in bold and a line of
  what it means, pressed anywhere in its box.
- **How many past days “Required” asks for** is a line under the choices, for a new metric that starts before today.

## Save

- **The preview of a new metric with a goal is on the made-up day of the step Goal,** still to answer, as in the picture: “2 of
  4 days, going well”. Answering it there moves the ring, and stores nothing. The metric really starts today.
- **The eight icons:** the chosen one, those *called* what the name says, those whose other words say it, then the list's own
  order. A word of three letters or fewer has to be one of the icon's words as it is, so “de” or “the” finds nothing.
- **They don't move while you try them.** One chosen from all of them comes first when they close. “No icon” is the first of
  all of them.
- **“Fix on screen 2” is now “Fix in “Answer””.** What is in the way of saving is in a card at the end, “Before saving”.
- **“Which way is good” and “Sums up as” are buttons side by side,** like every short choice.
- **The step's heading is “Preview”** (es: “Así quedará”), and the switch of a card is at the end of its line, in the step
  Goal too.

## The card that edits

- **On top, the metric's row as it is on the Log today,** with its ring, its line and one line of Stats. It follows what is
  changed before it is saved.
- **Back and Esc in a part go to the card,** with the focus on its line, and nothing is lost. On the card, Esc, “✕”, outside
  and “Discard” close it, and ask first when something changed. Something typed back as it was isn't a change.
- **A rating's new range changes two lines,** Answer and Goal, because the same goal is proposed on it. The button counts
  both.
- **While one line has a mistake, the others still say their before and after.** What the edit will do waits until it is
  right. “Save” opens the part with the mistake, on its field.
- **“More” says only what is set:** Important, what it comes after and its first day.
- **Name has a part of its own with one box.** Colour is beside the category and the icon, and not under “More”.
- **“From another day” starts at yesterday.** It isn't offered on a metric that began today.
- **“The past too” is only for a goal,** as before. Without one past result that changes, it says so, and can still be
  chosen.
- **History is at the end of the card too,** and asks about changes not saved, like Archive and Delete.
- **An archived metric has only History there:** it is brought back, or deleted, where it is listed.

## History, deleting and pausing

Decided 27 Dec. The three use the sheet part.

- **History:** each change with its icon, its date, before and after, and Undo. What Undo will do is said first, in the same sheet.
- **Deleting is one question,** with the name typed: what goes, counted, and the day it is erased; “Archive instead” as the choice that stands out; the export. Delete is off until the name matches, and Enter doesn’t delete before that. With nothing logged it is done at once, with Undo. ADR 0025 replaces the two questions of ADR 0019.
- **Pausing:** Today, A week, A month, Until I resume, or two dates. Under them, the day it comes back, and that what is logged meanwhile still counts in the averages. The first and the last day are inside the pause: a week from the 27th ends on the 2nd, and a month from 27 December ends on 26 January.

### Their finer points

- **An entry of History says what changed in its title** (“Higher goal”, “Changed category”, “3 changes”), not only that it was
  edited. Its date keeps the hour and the year, so two changes of one day can be told apart.
- **Undo opens a second page of the same sheet.** Esc, the browser's Back and the arrow go back to the list, on the same
  Undo; ✕ closes everything. The creator's own steps already did the same.
- **The delete's sheet has no “Cancel”,** as in the picture: ✕, Esc and Back leave it, and nothing is deleted.
- **Its title says “the category”** for a category, because a metric can have the same name.
- **The name typed** has to have the same capitals and accents. Spaces at its ends, or several in a row, don't count: a name is
  shown with one space, so nobody could see them.
- **A pause opens on “A week”,** as in the picture. Before, it opened with no end.
- **“Today” is always today.** The other three start on the day in “From”, and change “To” when it changes. A date picked in
  “To” leaves the four of them off.
- **A pause that is over already** says so, instead of a day it comes back that has passed.
- **A pause still starts today or on a past day.** Only its last day can be to come.

![History, the question of a delete, and a pause](session-3b/history-delete-pause.jpg)
