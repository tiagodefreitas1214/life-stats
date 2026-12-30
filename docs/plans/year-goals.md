# Year goals (after Phase 5)

**Goal:** something big to reach by a day the user chooses, apart from the daily metrics.

The rules are in [`docs/specs/year-goals.md`](../specs/year-goals.md), and why the data is as it is in
[ADR 0026](../adr/0026-year-goals-and-schema-version-5.md). Milestone "Year goals (after Phase 5)". One issue, one branch and one PR
each.

**Status:** both sessions are built (29 to 31 December 2026). **What is left is that the user checks it by hand,** with the list at the end. Then
this file goes to `docs/archive/`.

## Session 1: how they work

What is under the goals: the data, the calculations, what can be done with one, and their tests. **It draws no new screen.** The
only thing that looks different is the tags of the Timeline.

- [x] **Y1.1** The model (#366)
- [x] **Y1.2** The calculations (#367)
- [x] **Y1.3** The tags (#368)
- [x] **Y1.4** Making and changing a goal (#369)
- [x] **Y1.5** Writing in a goal, and its event (#370), in two PRs: what is written first, then the event
- [x] **Y1.6** The end of a goal (#371)
- [x] **Y1.7** The demo, and all of it together (#372)

## Session 2: how they look

With pictures the user has approved, in [`docs/specs/design/goals.md`](../specs/design/goals.md).

- [x] **Y2.1** The ground (#381): the documents and the smallest text; an item without a position; a new total in one save
- [x] **Y2.2** The goals side, to look at (#382): the store and the sentences; the switch, the cards and the groups
- [x] **Y2.3** Writing in a goal, on its card (#383): the parts shared with the Log; the box, “+1”, the checklist and Undo
- [x] **Y2.4** A goal, open (#384): its sheet and Back, month by month, what was written and changing it, the whole list
- [x] **Y2.5** The tags, one sheet for events and goals (#385)
- [x] **Y2.6** Making a goal (#386): the four steps, the six ideas, the reminders and the real card to try
- [x] **Y2.7** Changing a goal, and its end (#387): the menus, the card that edits and the History; more time, doing it again, and Settings
- [x] **Y2.8** The goals on the Log and on the Timeline (#388): the notice, the way to a goal and back, and the event of a reached one
- [x] **Y2.9** The celebration (#389): its sheet and the confetti, as a part of its own, and when it comes
- [x] **Y2.10** All of it together (#390): the goals at the limits, Back from every sheet, a new day with the page open, and the user's documents

### What was decided on the way

The look, with all that was decided while it was built, is in [`design/goals.md`](../specs/design/goals.md), and the numbers in
[`app-numbers.md`](../specs/app-numbers.md). Every line of `goals.md` is built. What it leaves for later is under its last heading, and here below.

- **The demo has 16 goals,** two more than session 1 left, so that every kind, group and pace is there to be seen.
- **A goal that ends while it is open says so at once, and still waits on the Log,** until it is opened: only opening one checks it, and what its end
  met is celebrated then, never by itself.
- **A quick press on “+1” could be lost,** on the Log too: it went down on a face that was drawn again under the finger as the one before was saved.
  Now the face takes no press, and its button does.

### Where it differs from the pictures

The text wins over them. What differs:

- “Got to 8 of 10 · ended on 30 June” in one line, as the text says, and a sum of 129 has “Add” and not “+1”.
- A checklist says “3 of 5”, never “dishes” or “countries”, because its items have no unit. The money goes after its number in English too.
- The second sketch of `open.jpg`, a line of the values under a sum, isn't built: a sum has its months, and a value its line.
- The card that edits has two more lines, Why and Timeline, which the text asks for.
- “It is on your Timeline, today” stands on a lighter ground, so that “See” can be read in the four palettes.
- On the narrowest phone with the largest text, the day of a reached goal goes under its words and not beside them.

### Speed

On this PC at a third of its speed (the loop of `docs/dev-setup.md` read 412 ms), five years of days and 200 goals: a “+1” on a goal, until the new
number is seen, 229 ms, and one on the Log 203 ms. The goals side opens in 231 ms the first time, and in 84 ms after that.

### To check by hand, on the demo

`npm run dev` in `web`, then `http://localhost:5173/?demo-days=150`. About ten minutes, in this order.

1. **Timeline → Goals.** Read a card of each kind. Press a tag, and the search.
2. **“Read 24 books”:** press “+1” quickly until it is reached. Every press counts, and the celebration comes once you stop. Press outside it.
3. Press the total beside “+1”, write 20, and read what it says before “Done”. It asks about the event. Then Undo.
4. **“Run 300 km”:** “Add”, write a number, press outside, and “Recover”.
5. **“Cook a dish from 12 countries”:** press an item, Undo, and “See all”. In the goal, the pen of one that is done.
6. **New goal:** once from an idea and once with your own words. Try the card of the last step.
7. **“⋯” of a goal:** Edit two things, look at its History, and undo from there. Abandon it, and Undo.
8. **Out of time:** “Give it more time”, and “Do it again”.
9. **The Log:** its notice says how many goals wait. Open one from there, and go Back.
10. **Timeline → Events:** a reached goal has its trophy. “⋯” → “See the goal”. Then all of it on a phone's width, in dark.

## Later, and built by neither

The badges by tag and year, the summary of the year, sync (Phase 10), and a goal that reads a metric.
