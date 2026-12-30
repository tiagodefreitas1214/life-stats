# Year goals: how they work

The rules of the phase "Year goals", from the engineering plan (29 December 2026), with what the user decided when they were
compared with the code that same day. They are complete. Why the data is as it is: [ADR 0026](../adr/0026-year-goals-and-schema-version-5.md).
How the goals look: [`design/goals.md`](design/goals.md).

A year goal is something big the user wants to reach by a day they choose: "read 12 books", "save €5,000". It is apart from the
daily metrics: it is updated when something happens, not every day, and it never shows in Stats, records, correlations, streaks or
the days to fill in. A goal never reads a metric. **The user decides what is a metric and what is a goal,** and the app neither
blocks nor corrects the choice. Every name, unit and number here is an example, never something the code knows.

The phase is called "Year goals", but a goal lasts what the user says, from days to several years.

## The five kinds

| Kind            | Example                                                     | What the user writes              | Reached when                                                                                                                                                                                              |
| --------------- | ----------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sum**         | 12 books, €5,000, 300 km                                    | What was added: +1, +150, or −200 | The sum gets to the number                                                                                                                                                                                |
| **Value**       | Weight 82 → 75 kg; 5 km under 24:30                         | The value of today                | It counts one of two ways, chosen when the goal is made: **at the end** (the default), the last value written is at the number, or past it, when the term ends; or **at some point**, any value got there |
| **Average**     | Finish the course with 8, or with 1.3 where lower is better | Each result                       | The average meets the number when the term ends                                                                                                                                                           |
| **Checklist**   | These 5 dishes, or 5 of these 8                             | Ticks an item                     | Every item is ticked, or as many as the user asked for                                                                                                                                                    |
| **Done or not** | Run a marathon                                              | "I did it", and the day           | The user says so. The app never judges it                                                                                                                                                                 |

- "Visit 5 new countries" can be a sum, where any country is a +1, or a checklist of five written down. The user picks.
- There are no goals to stay under a limit or inside a range. A metric with a yearly goal does that better.
- A value and an average say which way is good, up or down. A value at the end needs a value to start from. For one at some point it
  is optional; without it there is no percentage. It always starts short of its number.
- A number can be a time: minutes and seconds (24:30), or hours and minutes (1:45). Times are stored as whole numbers of the smallest
  unit, so that nothing is lost in decimals.
- **The limits** are the metrics': a name and an item have up to 60 characters, a unit 12, a number 3 decimals and up to
  1,000,000,000. A "why" and a note have up to 5,000 characters, as an event's description, and the words of "I did it" 120, as its
  title. A checklist has 1 to 100 items. The app sets no limit on how many goals there are.
- A sum never takes a 0. A value and a result can be below 0 (a balance from −2,000 to 0); a time can't, though a sum of time can
  have time taken back.

## The term

- It has a first day and a last day, both included. A day starts at the user's hour, 4:00 unless stored, as everywhere.
- **The first day** is today, a day to come, or one already past: a goal thought of on 7 January can start on 1 January, and what
  was done since then is written with its own day.
- **The last day** is any day the user picks, or none: "until I reach it". That is only for the kinds reached on a day: a sum, a value
  at some point, a checklist, done or not. An average and a value at the end need a last day.
- A goal with no last day has no pace and no reminders.

## What is written: entries

- An entry has a day, an amount or a value, and an optional note. A ticked item has its day and an optional note too.
- Its day is within the term and never in the future.
- **The day it was done counts, not the day it was written.** The last kilometres run on 30 December and written on 2 January, with
  the goal already out of time, make it reached on 30 December.
- **The last value** is the one of the latest day; of two on the same day, the one written last.
- Entries can be changed and deleted, with Undo. A deleted entry is marked, as every row.
- Each press of +1 is an entry of its own.
- **A sum's total can be written too, in one save.** More is one entry of the difference, on the day and with the note given. Less takes
  back what was written last, whatever its day, and the last entry it gets to may be left smaller. What was taken away ("−200") stays, and
  a total is never below 0. Its Undo brings back exactly those entries, except one changed again since.
- **Progress is always worked out from the entries, never stored.** Two devices that add offline then agree without anybody marking
  anything.

## Progress

| Kind        | Progress                                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| Sum         | sum ÷ number. It can go past 100%: 8 of 6 is 133%                                                                 |
| Value       | (start − now) ÷ (start − number), with the last value, or the best one if it counts at some point. From 0 to 100% |
| Average     | None: the average so far beside the number                                                                        |
| Checklist   | ticked ÷ asked for                                                                                                |
| Done or not | None                                                                                                              |

A value goes from its start, not from zero: from 85 to 75 kg, 80 kg is 50%. No progress goes below 0%.

An average is compared with the number as it is, never rounded first: 7.996 doesn't meet an 8.

## The four groups

A goal is in the first of these that is true:

1. **Reached.** For a sum, the first day at whose end the sum of all entries up to that day is at least the number. So taking money
   out weeks later doesn't undo it, and a mistake corrected on the same day never counts. For a value at some point, the first day
   with a value that meets the number. For a checklist, the day of the tick that made enough. For done or not, the day the user gave.
   An average and a value at the end are judged only once the last day is over, and their day is the last day.
2. **Abandoned.** The user stored it.
3. **Out of time.** Its last day is over.
4. **Active.** The rest, one that hasn't started yet too.

Only two things are stored, because only the user knows them: the day of "I did it", and the day it was abandoned. "Reached" comes
before "abandoned", so a goal finished on one device and abandoned on another is reached.

- **What is judged at the end is not judged once it was given up.** An average or a value at the end abandoned on its last day or
  before stays abandoned when the term ends. Abandoned after its last day, on another device say, it had already been judged, and
  "reached" comes first. This is only for those two: a sum, a checklist, a value at some point or an "I did it" reached on a day
  always comes before "abandoned".
- A reached goal can still be added to until its last day. With no last day, always. What was done within the term and is written
  late, after the last day, can be written too.
- An abandoned goal can't be written in until it is taken up again.
- No goal is ever called failed, in the code's names either.

**Order:** active, the nearest last day first, and those without one after them; out of time, the last to end first; reached and
abandoned, the latest first. The rest of a tie, by when it was made, the first made first.

## The pace: is it going well?

The number is divided evenly over the term, and a goal is judged only by the parts of it that are over.

- **The parts** are months counted from the first day, or weeks when the term is three months or less. The parts always count from
  the first day itself, so 31 January, 28 February and 31 March, never drifting. A last piece that isn't whole counts as its share:
  1 January to 15 September is 8.5 parts.
- **A part is judged 7 days after it ends,** so whoever saves on the 5th isn't behind for it. January is judged from 8 February.
- **What is asked** is the number × parts judged ÷ parts in all. It rounds down to the decimals the number has: with none, to a whole
  number. Beware of 6.999999999: seven twelfths of 12 is 7.
- **Behind** is having less than what is asked.
- **Far behind** is being behind and needing, from now on, twice the first pace: (1 − progress) ≥ 2 × (1 − parts judged ÷ parts in
  all).
- Otherwise it is **going well.**

| Kind                | How it is judged                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sum, checklist      | As above                                                                                                                                                |
| Value at the end    | Its share against the share of the parts judged **on the day the value was written**, which the card will say. Before the first value nothing is judged |
| Value at some point | Not judged                                                                                                                                              |
| Average             | Going well when the average of now meets the number, otherwise behind. Never far behind. With no entry, nothing                                         |
| Done or not         | Not judged                                                                                                                                              |

Nothing is judged before the first day, without a last day, or once the goal isn't active.

These answers were worked out apart from the app. They are tests:

| Goal                                               | Answer                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| 6 books in 2027, none read                         | Going well until 7 March, behind from 8 March, far behind from 8 July   |
| 12 books in 2027                                   | Asks for 1 from 8 February, 6 from 8 July and 11 from 8 December        |
| 1 June to 31 August 2027                           | Weeks                                                                   |
| 31 January to 30 May 2027                          | 4 months, which begin on 31 January, 28 February, 31 March and 30 April |
| 6 books in 2027, 4 read, given until 31 March 2028 | Asks for 4 from 8 January and 5 from 8 February                         |

## Reminders

- The user picks none, halfway, thirds or quarters of the term. Never for done or not, nor without a last day.
- With N days in the term, reminder k of n is on the first day + round(N × k ÷ n). 1 January to 31 July 2027 in thirds: 13 March and
  22 May. The year 2027 in thirds: 3 May and 1 September. Two on one day are one, and none falls on the first or the last day.
- From its day, the goal is **waiting to be checked** until the user opens it. Opening it is enough, and stores the day; opening a goal
  that wasn't waiting stores nothing.
- **One for each goal at most:** after months away only the latest waits. Days before the goal was made don't count. Only an active
  goal waits for a reminder.
- **When the last day is over,** a goal that wasn't reached before it waits once more, to say how it ended. That is every goal with a
  last day, also with no reminders and done or not: it is no reminder, but how it ended. An abandoned one doesn't.
- When the last day changes, the reminders are spread again over the time that is left, from that day on. A reminder already over
  when the user chooses it, or changes the days, doesn't wait.
- The Log will show them as a line each. In this session there is only the function that answers which goals are waiting, and why.

## What can change, and what can't

- **Can:** the name, why the user wants it (optional), the tag, icon, colour, first and last day, reminders, the switch of the Timeline,
  the number, the spelling of the unit, the decimals while everything written fits in them, and the value it starts from while it is
  short of the number.
- **Never:** the kind, which way is good, whether a value counts at the end or at some point, and the time format.
- **The number** always stays past what is already done: with 3,500 saved, more than 3,500. The new one never makes the goal reached.
  For a sum, "already done" is the most there was at the end of a day, not only what there is today. An average has nothing already
  done while its term runs, so its number can change until it ends.
- **The first day** can't go after an entry. **The last day** can't go before today, nor before an entry.
- **A reached goal** keeps its number and its days. Whoever wants more does it again.
- **A checklist:** items can be added, renamed, and taken out unless they are ticked. They have no order of their own: the page shows them
  in alphabetical order, in its language ([ADR 0027](../adr/0027-a-checklist-with-no-positions.md)). At least one stays, and never fewer than the
  user asked for. Taking an item out never makes the goal reached: when it is the last one not ticked of "every item", it is refused.
  Nor does adding one take a reached goal back: that is refused too, except in a "5 of these 8", where it changes nothing.
- Each change is one entry in the goal's own History, with Undo, as a metric's (ADR 0016), but simpler: a goal has no versions. An Undo
  that would break a rule of today is refused, and says why. Entries aren't in the History. More time, abandoning, taking up, deleting
  and restoring are in it. Making a goal offers Undo, which deletes it, and is refused once something was written in it.
- **"Not before today" is for a last day the user picks.** The Undo of a change of it brings back the one there was, even a day already
  past, when nothing was written after it. What is judged at the end is then judged at that moment. The Undo of a change of the number
  brings back the one there was, unless that makes the goal reached.

## What can be done with a goal

- **More time,** out of time: a new last day, from today on. What was done stays, and the pace is worked out from the first day to the new
  last one.
- **Do it again,** out of time or reached: a new goal with the same definition, a new term and nothing done. The old one doesn't change.
  A value starts from the last one written, if that is short of the number; if not, the user gives a start and a number. With nothing
  written, it starts where it did. The number can be another one, with more decimals if it needs them, and so can how often it asks to be checked. A checklist's items are copied, not ticked. With no last day, it has
  no reminders.
- **Abandon,** active or out of time; and **take it up again.** Taken up when its last day is already over, it is judged at that moment:
  it is reached, on its last day, or it is out of time. The page can know which before saving. The reminders it missed don't wait.
- **Delete,** only abandoned or reached. One question, without typing the name, because abandoning already was a step before. It can be
  restored for 7 days, and then it is erased for good with its entries, items and History (`erase.ts`, as a metric). Its event on the
  Timeline stays, and loses the link. Goals are never archived.

## The event on the Timeline

- A goal has a switch, on at the start: when it is reached, the Timeline gets its event, by itself.
- **It is like one the user wrote:** the day it was reached, the goal's tag, and words that can be changed. Its words are the goal's name,
  or what the user wrote when saying "I did it" ("I ran a marathon"). That it is a goal reached is its `kind`, which the page says in its
  language, never part of the words. Renaming the goal later doesn't change them.
- **One for each goal, whatever happens:** its id comes from the goal's.
- It is written in the same transaction as what made the goal reached. A goal that is reached because a day ended, or because two devices
  came together, gets it when the database opens or a day begins, just after `eraseDue`.
- **Two devices that come together can take a goal back too,** with nobody to ask: its event stays, and the user can delete it.
- Taken off when the goal stopped being reached, it comes back when it is reached again: with the user's own words if they had changed them,
  otherwise with the ones of now.
- **A deleted goal makes and changes no event.** Restored, it is brought up to date in the same transaction.
- **When a change would take a goal back under its number,** the one that saves must know before saving, to ask whether the event stays.
- Deleting the event never touches what was done. It turns the goal's switch off, so the event doesn't come back; Undo brings both back.
- Turning the switch off by hand takes the event of a reached goal off, and turning it on brings the same one back.
- If the day it was reached changes, the event's day follows, unless the user had changed it.

## Tags

- **One list for events and goals.** An event can have several; a goal has one or none, and many goals can share one.
- **28 are built in,** in six groups, each with its colour:

| Group           | Colour | Tags                                                 |
| --------------- | ------ | ---------------------------------------------------- |
| Body and health | green  | Health, Sport, Body, Food, Rest                      |
| Mind            | violet | Well-being, Skills, Languages, Reading, Spirituality |
| Work and money  | blue   | Work, Study, Money, Projects, Paperwork              |
| People          | pink   | Family, Love, Friends, Social life, Pets             |
| Free time       | orange | Travel, Entertainment, Music, Art, Nature            |
| Life            | teal   | Life change, Home, Celebration                       |

- In Spanish: Cuerpo y salud (Salud, Deporte, Cuerpo, Comida, Descanso); Mente (Bienestar, Habilidades, Idiomas, Lectura, Espiritualidad);
  Trabajo y dinero (Trabajo, Estudios, Dinero, Proyectos, Trámites); Personas (Familia, Pareja, Amigos, Vida social, Mascotas); Tiempo libre
  (Viajes, Entretenimiento, Música, Arte, Naturaleza); Vida (Cambio vital, Hogar, Celebración).
- The five of before that stay keep their keys: `health`, `travel`, `change`, `work` (now only Work) and `social` (Social life). **Milestone
  isn't offered any more,** but an event that has it keeps it, with its name in both languages.
- The user can add tags of their own, and rename, recolour and delete those. Two tags can't have the same name, accents and capitals aside, in
  either language. Built-in ones can't be changed. "Milestone" is taken only in a log that still has it.
- **Deleting a tag** takes it off its events and goals, with Undo, and never deletes either. The Undo is refused, and says why, when
  another tag took its name meanwhile.
- A filter offers only the tags in use.

## What can go wrong, and its test

| Risk                                                                                    | How it is avoided                                                               |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A double press of +1 counts twice and can't be seen                                     | Each press is an entry of its own, with Undo                                    |
| A weight goal shows 88% because it counts from zero                                     | From its start, in its direction. A test for each kind                          |
| A race fails because a slower result came later                                         | At some point, the best counts                                                  |
| The event is made twice, or stays without asking                                        | One id for each goal, the switch, the question. Two devices, and back and forth |
| Two devices each add offline, the number is reached and nobody marks it                 | It is worked out from the entries                                               |
| Deleting a tag deletes goals or events                                                  | It only comes off them                                                          |
| A book finished on 31 December at 23:30, or at 2:00 that night, lands in the wrong year | Its day decides, with the start of the day. Tests around that night             |
| Changing the number flips the result                                                    | It stays past what is done, and a reached goal's can't change                   |
| A database that holds only goals counts as empty, and an import replaces it             | The first goal marks it as the user's, as a metric or an event does             |
| After months away a goal shows every reminder it missed                                 | Only the latest. Leap years, and terms of one to three days                     |
| A file brings a goal with no number, or an entry outside its term                       | One validator, for the page, the import and later sync                          |
