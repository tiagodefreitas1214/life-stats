# 0027. Schema version 6: an item of a checklist has no position

- **Status:** Accepted
- **Date:** 2026-12-30
- **Extends** [0026](0026-year-goals-and-schema-version-5.md).
- How a checklist looks is in [`docs/specs/design/goals.md`](../specs/design/goals.md).

## Context

0026 gave each item of a checklist a `position`, as a level or a category has, so that the user could move them. When the
screens were drawn, the user decided that a checklist is always in alphabetical order, so that no item looks more important
than another. There is no handle, and nothing to move.

The order can't be stored either. It depends on the language of the page: where "ñ" goes, and that "Chapter 2" comes before
"Chapter 10". One stored on a device in Spanish would be wrong on another in English.

A column that nothing reads isn't harmless. Each edit of the items would write it, two devices would disagree about it, and
whoever reads the schema would look for the screen that uses it.

## Decision

We will use **schema version 6**: the tables of version 5, without `goal_items.position`.

- **One function orders the items for the page,** `inAlphabet` in `web/src/goals/order.ts`, with the browser's own `Intl.Collator`
  in the language of the page: accents and capitals aside, and numbers as numbers.
- **The Repository answers with the items in no order that means anything,** always the same one: the first made first, then by id.
- **The History of a goal says its items as a set.** A list with the same names isn't a change, whatever order they come in.
- **While a checklist is being written,** the form keeps the order the user typed, and stores nothing of it.

An older database is handled as 0026 says: the demo's and an empty one are rebuilt, and one marked 'user' is refused, untouched,
with a message that says what to do. There is no migration.

## Consequences

- The order can follow the language of the page, and changes with it.
- Two devices that add items offline have nothing to agree on.
- An export of version 5 is refused, as every older one is.
- A goal, or anything else, logged by hand in the development app or in the browser with version 5 is refused after this change. The
  installed app (0.2.0) isn't touched.
