# timeline/: life events and the months in numbers

`TimelineView.tsx` is what its two sides share: the title, the switch (`side.ts`, which keeps the side in the address), the search
behind its button and one row of tags, each side with its own (`useFilter.ts`). `EventsSide.tsx` has the events by month, newest
first. The rules of what may be saved, found and grouped are in `events.ts`.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/timeline.md`. Its other side, the year goals, has its own
guide, `goals/CLAUDE.md`.

- **There is one form, new or edit** (`EventForm.tsx`, held by `useEventForm.tsx`): a panel beside the events from 1000 px wide, else a sheet. It is kept while
  the other side or another section is open or the window changes size, and what is typed in it is known to `unsaved.ts`, so leaving asks first.
- **All that can be done with an event is in its "⋯"** (`EventCard.tsx`). A delete is done at once with Undo (`change.ts`): the row
  is marked, and Undo takes the mark back.
- **Tags** (`tags.tsx`, on `model/tags.ts`): an event names a built-in one by its key, shown in the page's language and in the colour of
  its group, and one of the user's own by its id. A log holds a row for a built-in one only once something uses it. The row above has
  `tagsUsed()`. A tag that is no longer there is never drawn, hides nothing, and isn't saved (`tagsThere`).
- **They are chosen in one sheet, for events and goals** (`TagPages.tsx`): `useTagPages()` gives its pages, and whoever asks draws the
  `Sheet`, its own or the next page of the one that is open. Making, changing and deleting one are `tagChange.ts`, which reads the
  events and the goals again when one goes or comes back.
- **The numbers of a month are Stats' own** (`month.ts`): its range, its figures and its change. A month still running is compared
  with the same days of the month before. Never work one out here.
- **Three metrics are in view**, which open into all of them, archived ones too. Each month is worked out as it comes near.
- **An event may be a year goal's** (`kind` 'goal_reached', `goal` its id): the app writes it, and then it is like any other. Deleting it
  turns its goal's switch off, so it doesn't come back, and Undo brings both back: the Repository does it, never the page. That it is one
  comes from its `kind`, and how it went from the goal as it is now (`wentSaid` of `goals/say.ts`): neither is ever part of its words.
- **Whatever goes to an event goes through `goToEvent()`** of `toEvent.ts`, which shows it whatever the search and the tags hide.
- An event keeps its text when the metric it names is erased, and loses only the link.
- Which charts show the events is `marksEvents` in `data.ts`.
