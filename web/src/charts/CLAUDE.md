# charts/: our own SVG

No chart library. Each drawing is planned with no DOM (`linePlan.ts`, `amountPlan.ts`, `pairPlan.ts`, `capsulePlan.ts`, `columnPlan.ts`)
from what `stats/` or `correlations/` worked out, and a component turns the plan into SVG.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/charts.md`, `docs/specs/design/stats.md`.

- **Nothing here judges or adds up.** What a mark is worth, and how its goal went, comes in the plan's data.
- **A card and the main chart draw amounts and levels from the same plan**, each in its own size. Change the plan and both follow.
- **A chart is drawn at its real size** (`useSize.ts`), so its text is never scaled.
- **A card's drawing never makes the card taller** (`useRoom.ts`): beside a taller card it grows into the room there is.
- **The four large ones are read in one way** (`Reading.tsx`: line, amounts, pair, calendar): one place at a time, by mouse, finger or
  arrow keys, and a slider for a screen reader.
- **The small ones are read by the mouse alone** (`CardLabel.tsx`): what a finger, the keys or a screen reader need is on the main chart.
- **A label is never over its mark or outside its card** (`labelPlace.ts`).
- **A day with no value has no mark, and never a zero.** A default (a No, a 0) is a value once its day is over, and is drawn.
- **Colours are names in a plan and tokens in a component**, and a font size is `textPx()`.
- Two hundred cards have to stay light: one path for each kind of mark, not an element for each day.
