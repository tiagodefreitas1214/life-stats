# timeline/goals/: the year goals on the page

The second side of Timeline. What a goal means, every number and every state of it, is in `web/src/goals/`, with no DOM; what is saved,
in `web/src/repository/yearGoals.ts`. Here is only what the user sees and presses.

**How it looks and behaves:** `docs/specs/design/goals.md`, which wins over its pictures, with `docs/specs/design.md`.

- **The page works nothing out.** A number or a state that is missing goes in `web/src/goals/`, pure and with its test.
- **Every sentence of a goal is in `say.ts`**, from those numbers, so a card, the goal, open, and the Log say the same. No sentence
  depends on what the user wrote ("1 a month", never "one book a month"), the unit goes after the number, and no goal is ever called
  failed.
- **In Spanish a goal has its own words** ("Lograda", "Va bien", "Atrasada"), which aren't the metrics'. They are all in `yearGoals.*`.
- **A goal is read through `goalReading(goal)`** of `web/src/data.ts`, which keeps it until the goal changes or a day begins.
- **What isn't on screen isn't drawn again** (`skip` in `GoalsSide.tsx` and `timeline/EventsSide.tsx`), a card only when its goal, the day or its
  looks change (`memo`, with `lookOf` of `shown.ts` in plain texts), and one out of view takes no time (`content-visibility`). With 200
  goals the side opens as fast as the Log: `npm run perf` measures it.
- `GoalCard.tsx` is an active goal, `GoalDrawing.tsx` what it draws, and `GoalGroups.tsx` the other three groups.
