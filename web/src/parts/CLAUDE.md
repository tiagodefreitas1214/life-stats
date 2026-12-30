# parts/, components/ and icons/: what every screen is made of

One version of each part, with its styles in `parts.css`, loaded after the page's own. A screen never makes a button, a field, a
menu, a sheet or a calendar of its own: it uses the part, or the part gets the new state.

**How they look and behave:** `docs/specs/design.md`, "Parts and movement".

## Changing or adding a part

- **A new part or state goes on the developers' page too** (`parts/page/`, at `/parts.html` under `npm run dev`;
  `?palette=ink-mint&mode=dark` for one look), in English only. `e2e/parts.spec.ts` reads its contrast and size there, in every look.
  The built app doesn't have that page.
- **What a button shows and may be drawn again while a finger is on it takes no press of its own** (`pointer-events: none`, as the face of
  "+1"): the browser gives no click when what the finger went down on is gone.
- **What can be pressed is 44 px high at least.** Colour is never the only sign of anything: a state has its sign and its word
  (`components/StatusMark.tsx`).
- **How a goal is going has one place of 44 px** (`components/Ring.tsx`): the ring or a small drawing. Its length moves only under
  `data-live` (`useLive`).
- **What answers a row of the Log answers a year goal too:** the button that opens it and the pill with "+1" (`AnswerButtons.tsx`), and in
  the sunk box (`.openbox`) the number, − and +, the usual ones and "Done" (`Amount.tsx`). They only draw the words they are given:
  a metric's are in `RowButton.tsx` and `log/answers.tsx`, a goal's in `timeline/goals/`.
- **A number that changes under a finger stands in `components/Steady.tsx`**, as wide as the widest text it can show, so nothing beside
  it moves.

## What opens over the page

- **A menu is always seen whole** (`menuPlace.ts`): under its row, over it or beside it on a laptop, never over the name; a sheet on a
  phone. It is in the page only while it is open, so a closed one takes no press. Its title says whose it is: the words of what it is
  for are marked `data-about`, and in them the name, `data-name`.
- **A sheet, a question and the creator say they are open** (`over.ts`). The browser's Back is their Esc, and behind a question nothing
  changes the day, the view or the row. A sheet that is a step of its own in the browser's history (`step`, a year goal) is left by Back as
  a page is, and what stands over it still closes first.
- **Every `<dialog>` opens and closes through `components/useModal.ts`**, which gives the focus back to what opened it; a row's menu
  makes its own button that.
- **What is worth celebrating is one part** (`Celebration.tsx`, its confetti in `confetti.ts`): it is given its words, its icon and its colour, and
  knows nothing of what is celebrated, nor when. Who does decides that (`timeline/goals/celebrate.ts`).
- A question is `ask.ts` (yes or no, or which of two ways to go on, `askWhich`), or a `QuestionSheet.tsx` of its own when it holds more than words. Never `window.confirm`.
- A sheet's second page has its way back (`onBack`), which Esc and the browser's Back take too; with more than two, it says which one it is
  (`page`).

## Lists, dates and dragging

- **A list to choose one from is a real `<select>`** (`Select.tsx`), with the app's look where the browser can.
- **There is one calendar** (`Calendar.tsx`, its rules in `month.ts`), and `DateField.tsx` holds a day **or what was typed and isn't one**:
  a form asks `isDay` before saving.
- **Dragging uses no library** (`components/useDragOrder.ts` on `dragOrder.ts`): a handle with `touch-action: none`, a drag only past
  6 px, and Esc puts the row back. The keyboard always has another way.
- `components/useWide.ts` has the widths the screens are drawn for: 1000 px for two columns, and `usePhone` up to 640 px. Use it, so
  what a screen draws and what the header holds change together.

## icons/ (ADR 0017)

- **Never a typed symbol as a sign** (`interface.test.ts` checks), and each interface icon has one meaning in the whole app: "Icons" in
  `docs/specs/design.md`.
- **The files are Lucide's, copied unchanged** into `lucide/` (what a metric can have) and `interface/` (the app's own), with the
  `LICENSE`, which is also in `web/public/third-party-notices.txt`; `icons.test.ts` checks both.
- A metric's icon has its name and search words in both locales, and stands in `icons.ts` in the order screen 4 offers. A name this version
  doesn't have draws nothing.
