# settings/: Settings and its screens

A short first page (`SettingsView.tsx`): how the app looks and reads, then a line for each screen, which says what it holds
(`held.ts`). A new long list gets a screen of its own (`screens.ts`), never a longer first page.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/settings.md`.

- **The open screen is in the address** (`#settings&screen=metrics`). A line that opens one adds a step to the browser's history,
  and Back returns to the line it left. It stays as it was when the section changes. On a phone Archived and Deleted are one.
- **A setting is chosen through `choose.ts`**, here and on the welcome screen, so both show the same one. How to add a value is in
  `web/src/CLAUDE.md`.
- **The look has two copies:** the database is what counts, and `look.ts` keeps another in the browser's storage, which
  `index.html` puts on `<html>` before the first frame. Both are written together.
- **Moves are done one at a time** (`moves.ts`), each reading the order as it is then, so two quick presses move a row two places.
  Every order that dragging changes can be changed without a mouse too.
- **After a move or a save the focus goes to the row's "⋯"** (`focusRow.ts`).
- **What a row's menu offers comes from `editor/choices.ts`.** In Settings the same menus have no day to skip, and have Move up and
  Move down.
- **Categories and lists** save through the repository and then read again only their own part of the store (`categories.ts`,
  `lists.ts`): neither changes a reading. A list never changes a metric.
- **"Other"** is here as any category, renamed, coloured and moved, but never archived or deleted.
- **Archived, Deleted and Paused** (`Archived.tsx`, `Deleted.tsx`, `Paused.tsx`): a deleted category has its metrics under it, each with
  its own Restore, and the year goals have a card of theirs; each thing deleted says the day it is erased for good.
- **An empty screen is the same card everywhere:** an icon, a line and its button.
- **Export and Import** (`YourData.tsx`) are `backup/`'s, whose rules are in `web/src/model/CLAUDE.md`. The page says that the files
  aren't encrypted.
