# The welcome screen, and the first days

What someone sees who opens the app with nothing in it, the demo, and a database of another version.

## The first days of a new user

The design is for someone who opens the app with nothing in it, before it is for someone with a year of data. Today, one metric made and nothing logged gives a Stats page with “0 of 0 days” and five empty sections. Each screen has a first state:

| Moment | What it shows |
| --- | --- |
| Nothing yet | The welcome screen, without the bar: the templates, your own metric, the demo, a copy, and at the end the language, the palette, and light or dark. Settings has the same choices, always |
| The first metric is saved | The Log, on its row. The streak card says “Log one thing to start”. No days to fill in, no lists, no count of goals |
| One or two metrics | One centred column on a laptop, not two half-empty ones |
| A metric without a goal | Its small drawing with only the days since it began. Never an empty ring |
| The first period of a goal | Never amber, red or grey: see [`ring.md`](ring.md), “The first period, and any broken one” |
| Stats, nothing logged | One message with a button to the Log. No empty chart, card or table |
| Stats, the first days | The days there are, with no average line until there are 10 of them. A card shows its figure, and no comparison until there is a period before |
| A part that needs more days | One line in its place, with what is missing: “By weekday needs 3 more weeks”. Records say how many days are missing for the first one |
| Everything archived or deleted | The Log says so, with “New metric” and the way to restore |
| The Timeline, empty | One line, and the button to add the first event |
| Lists, Paused, Archived or Deleted, empty | The same card for the four: the icon of its line in Settings, one line, and its button where there is something to do from there |

The other end counts too: 200 metrics, a name of 60 characters, a unit of 12, 10 levels, a rating from −5 to 5, three decimals, and five years of days.

### Its finer points

- **The welcome screen's title** is the sketch's, “What would you like to understand?”. The top bar already says the
  app's name, so it isn't said twice. The demo and the import are plain text, so the first metric stays the main thing.
- **Language, palette, and light or dark** close the welcome screen, as in Settings. What is chosen there shows in
  Settings too. On a laptop the four palettes are two by two.
- **With one or two metrics** the Log is one narrow column in the middle, has no count of goals, and folds nothing by
  itself. “New metric” is right under the rows.
- **The count of goals by state** waits until something is logged.
- **“Tap when you did it. A day you don't tap counts as no.”** is under the first yes or no answered with one tap, on
  today's Log, until the day after its first tap. It isn't on a required one or one with two words of its own, where it
  wouldn't be true. The creator says the same in the card of that answer.
- **An empty screen is a plain card** with one line and its button, not a warning: Stats with nothing logged (“Go to the
  Log”), the Timeline without events (“Add the first event”, which opens the form; no search and no filters until then),
  and the Log with every metric archived or deleted.
- **With every metric archived or deleted,** the Log says so, with “New metric” and the way to the archived ones, or to
  the deleted ones. It has no streak, pause or skip then. A list with nothing in use says so in one line.
- **There is no “before you started” message.** Any past day can be filled in, so no day is before the start.

- **The first look of a new user** is Blue & violet, and light or dark as the system.
- **A part of Stats without enough days is one line** that says what it needs. What each one needs is in
  [`stats-patterns.md`](stats-patterns.md) and [`stats-cards.md`](stats-cards.md).

## The demo

- **A line above every section** says that this is a demo, with “Start my own”. It and “Start from zero” are the same sheet, with
  the copy to save first inside it. The button that saves it is “Save a copy”: the same file as “Export everything”.

## A database of another version

- **The screen has two titles,** for data from an earlier version and from a newer one. A demo, or an app with nothing in it,
  is made new without asking, as before: only the user's own data gets this screen.
- **The copy** holds every table the file has and every row, with its version number, in the same form as an export. This
  version refuses to import it, and the screen says so before it is saved.
- **The demo beside the old data** lives in memory: it offers no export, no import and no “Start my own”. The line at its
  top says its changes are lost, and “Leave the demo” goes back to the screen.
- **“Start from zero” asks twice.** The second question says whether a copy was saved, and offers it again. The look and the
  language stay; everything else goes in one step that finishes whole or changes nothing.

Before 0.7.0 the old file has to be kept: [`before-0.7.0.md`](../../plans/before-0.7.0.md).
