# Settings

A short first page, and each long list on a screen of its own.

- **The first page is short:** the four palettes, light or dark, text size and language in view. Then a line for each of Metrics and categories, Lists, Paused, Archived, Deleted, Export and Import, with how many there are and the day the next one is erased, or “None”. “Your data stays on this device” closes it.
- **Each line opens a screen of its own,** with the way back, an address (`#settings&screen=metrics`) and the browser’s Back. On a phone, Archived and Deleted share a line and a screen.
- **Metrics and categories:** a search, “New metric” and “New category”, a card per category, a line per metric with its goal in words. The order changes by dragging the handle, or with Move up and Move down in “⋯”. Everything else is in “⋯”.
- **Lists:** each with its metrics in words, and “⋯” with Edit, Move up, Move down and Delete (at once, with Undo). Editing one is a sheet: its name, then the metrics, the chosen ones first and in their order.
- **Paused** has Resume, until when, and “Pause everything…”. **Archived** has “Use again”, and “⋯” with History and Delete…. **Deleted** has the day each is erased, and Restore; a deleted category keeps its metrics under it, and the year goals have a card of their own.
- **The lines between rows** are 1.5 px, in one colour, `--row-line`, on every list of the app.

## The first page and its screens

- **From 1000 px wide the first page has two columns:** how the app looks, and beside it the lines. A screen is one column.
- **On a phone the text of the rules wins over the picture:** Paused, Export and Import have a line each, and the language is
  in view.
- **A palette is shown in its two light colours in both modes,** as in the picture. The larger previews of the welcome
  screen stay there, with a line about each palette.
- **“Match system” is now “System”,** for the mode and for the language.
- **The sizes of the text are drawn, “A” with less and more,** and a screen reader says “Small”, “Normal” and “Large”.
- **Settings is where it was left** when you come back from another section. Pressed again on one of its screens, it goes to
  its first page.
- **The metrics in use are counted, and the categories you made:** “Other” counts only with a metric in it.
- **The next one to be erased:** with several days, the line of Deleted says only the first.
- **Every address of before still works:** `#setting-archived` and the others open the screen of the same name.
- **A line of Settings with nothing in it stays,** and says “None”.

- **The palette, the mode, the text size and the language are kept on each device.**

## Its lists

- **A category's name and colour, and a list, are sheets now.** Closed with something typed, they ask first, as every form
  does. So nothing half written waits behind another screen any more.
- **A metric's row says its goal, not how it is answered,** as in the picture. That is on the card that edits it.
- **The search looks at the names of metrics and of categories.** A category found by its own name shows whole. While there is
  something in the search nothing can be put in order, because some rows are out of view.
- **Move up and Move down** are only in the menu while the row can go there. After a move the focus is on the same “⋯”, and a
  screen reader hears the new place.
- **A list's metrics have a handle that also takes the arrow keys,** and Home and End. With one chosen there is no handle.
- **A list no longer shows its metrics by category in its sheet:** the chosen ones are first, in their order, then the others in
  the order of the Log.
- **“Unarchive” is now “Use again”,** in Spanish “Recuperar”, with how many days are logged and up to when.
- **An empty category doesn't offer “Pause its metrics…”:** there is nothing in it to pause.
- **A fault from before:** with a metric deleted, editing one of its lists and then restoring it could bring it back one place off.
  Now it comes back after the same metric.
- **The line of 1.5 px** is also under a category's name on the Log and under the title of a menu.
- **Archived and Deleted have no button in their card:** what fills them is done from a metric's menu, and their line says so.
  Paused has “Pause everything…”.

![Settings, and its screen of metrics and categories](session-3b/settings.jpg)

![Lists, editing one, archived and deleted](session-3b/settings-lists.jpg)
