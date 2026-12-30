# shell/, App.tsx, main.tsx, nav.ts, motion.ts and press.ts: the frame

**How it looks and behaves:** `docs/specs/design.md` ("Navigation and layout", "Movement") and `docs/specs/design/welcome.md`.

## Starting

- **`main.tsx` is the only module that does something when it is imported:** it opens the database, puts the saved settings on the
  page (`settings/look.ts`) and draws `App`. It picks the driver, and hands it to `backup/files.ts`.
- **What the page shows follows the store's `origin()`:** 'new' is the welcome screen (`Welcome.tsx`), in place of the sections;
  'demo' has a line above every section with "Start my own" (`DemoLine.tsx`); 'user' has neither.
- **A user's database of another schema version, older or newer, is never changed** (`OtherVersion.tsx`): a copy of every row
  (`copyOfOther`), the demo in memory (`repository/memoryDemo.ts`), or a new start after two yeses.
- **The page is drawn once as it starts, when all of its data is there**, and a section pressed while it still loads stays open.
- The welcome screen and Settings choose the look through the same `settings/choose.ts`.

## The sections and the address

- **Four sections** (`views.ts`): Log, Stats, Timeline, Settings. A new one also needs its icon, its words in both locales and the
  end-to-end tests' `TABS`.
- **The old addresses still lead somewhere** (`hash.ts`): Records, Missing data and the parts of Settings. Keep them when a screen
  moves.
- **A view changes section or address through `nav.ts`**, never by importing `App.tsx`.
- **`stepBack` is the page's own Back:** the address isn't written while it lasts.
- **The bar** (`Tabs.tsx`) is at the top, or at the bottom up to 640 px wide. `--bar-top` and `--bar-bottom` are the room it takes, and
  whatever sticks or stands at an edge keeps clear of them.
- **Closing the page asks first** while an answer is being saved or couldn't be, or while an open row, the creator, the card that
  edits, a category's or a list's sheet or an event's form holds something not saved. In the app those forms ask as they close.
  An answer that couldn't be saved asks only before another day: another section loses nothing. A new form that can hold
  something has to say so there.

## Messages

- **One message bar** (`NoticeBar.tsx` on `notice.ts`), for what was done at once, with Undo or "Recover". The next message takes its
  place. What can be undone isn't asked about first. A sheet that stays open after something is saved in it (`message` of `Sheet`) has the
  bar in it, and then the page's own is empty: never two.
- The app asks its own questions (`parts/ask.ts`), never `window.confirm`. While one is open nothing behind it changes (`isAsking`),
  and what comes by itself, as a new day, waits (`onceAnswered`).
- **A new day with the page open** (`followTheDay` in `App.tsx`) also does what opening the database does: `beginDay` erases what is due
  and writes the events of the goals that ended reached.

## Movement (`motion.ts`, `press.ts`)

- **Everything that moves from code is in `motion.ts`**, on the browser's own animations and **never a View Transition**, which takes
  the presses while it runs (`style.test.ts` refuses one).
- **A page works from its first frame**, a new change takes over from one still moving, and with "reduce motion" on it is only drawn.
- `comeIn` is for a section or a day, `useSlide` for a screen of Settings, a step or a sheet's second page. `drawMoving` draws a change
  and moves what is marked `data-moves` from where it was: that name has to be the only one like it on the page. The store draws the
  definitions and the events through it.
- **A press belongs to the button it began on**, though that one moves away under the pointer (`press.ts`).
- `e2e/motion.spec.ts` presses in the middle of every movement and goes through every screen with "reduce motion" on.

## Errors

A card that can't be drawn says so in its place (`components/CardBoundary.tsx`, round each Log row, card of Stats and its records,
chart, the correlations and each Timeline month) and tries again once the data changes. A new card or chart goes inside one.
