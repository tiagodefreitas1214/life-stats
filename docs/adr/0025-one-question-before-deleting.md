# 0025. One question before deleting, with the name typed

- **Status:** Accepted
- **Date:** 2026-12-28
- **Supersedes** one point of [0019](0019-deleting-asks-for-the-erase.md): "deleted only after two questions".
  Everything else in 0019 stands: the erase 7 days later, what is deleted at once, categories, restoring, and the
  repository's refusal of a delete without the name.
- The design is "History, deleting and pausing" in
  [`docs/specs/design/creator.md`](../specs/design/creator.md).

## Context

0019 asked twice. The first question said what goes and offered the export and "Archive instead". The second asked for
the name. Its button, "Continue to delete…", did nothing but open the second one.

In use, the first question was one press on the way to the second, and a person who reads the same step every time
stops reading it. And while the name was being typed, what would go was no longer on screen.

What protects the data was never the number of questions. It is the name typed, "Archive instead" in view, the export,
and the 7 days.

Options:

- **Keep the two questions.** Longer, and no safer.
- **One question with a button and no name.** One press would then be enough to delete years of days.
- **One question, with the name typed in it.** Chosen.

## Decision

- **One sheet** holds all of it: what goes, counted, with the lists and the "comes after" it is in; the day it is erased
  for good, and until when it can be restored; "Archive instead", which stands out (not for something already
  archived); the export; and a field for the name.
- **Delete is off until the name matches.** Enter in the field does nothing before that, and the same as the button
  after it.
- **How the name is compared:** as it is shown, capitals and accents included. Spaces at the ends, several spaces in a
  row and the two ways a computer writes an accent don't count. For a name that follows its template, either language
  is accepted, as in 0019.
- **The page and the repository use the same function** (`isNameTyped`), so Delete is never on for a name the repository
  would refuse. The repository still refuses a delete without the name, whoever asks.
- **A category's question** says "the category" in its title, because a metric can have the same name.
- **Nothing ever logged** is deleted at once, with Undo, as before.

## Consequences

- One step less, and what goes stays on screen while the name is typed.
- As safe as before: nothing is deleted without typing its name, and everything can be restored for 7 days.
- The sheet is longer. In a small window it scrolls, with Delete always in view at the foot.
