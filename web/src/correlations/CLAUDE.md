# correlations/: How your metrics move together

A part inside Stats, over a range of its own, All at first (`stats/Patterns.tsx`). The numbers are in `maths.ts`, the pairs
in `pairs.ts`, the words of a link in `words.ts` and those of the chosen pair in `pairWords.ts`.

**How it looks and behaves:** `docs/specs/design.md` and `docs/specs/design/stats-patterns.md`.

- **A day with nothing logged at all is left out** (`loggedAtAll`): a day without the app says nothing about how two metrics move
  together, and its defaults would link them by themselves.
- **What a link means is never stated as a fact** (`meanings.ts`), and how sure it is always goes with it.
- **Each metric's column of values is read once per range**, whatever the number of pairs: 200 metrics are 19,900 pairs.
- **The grid of all pairs is drawn once it is opened** (`Matrix.tsx`). It is the slowest part of the app.
- **The pair and the lag are in the address** (`selection.ts`), apart from `stats/place.ts`, so choosing a pair redraws only this
  part. With "Next day", one metric's day is read against the other's day after.
- **Every kind of metric has its own way to be said** in a pair. A new kind needs its words in `pairWords.ts`, its groups in
  `groups.ts` and its sentence for the "i" in `explain.ts`.
- The three drawings of a pair are planned in `charts/pairPlan.ts`, from the groups of `groups.ts`.
- Colours: the palette's main one for "together" and its second one for "opposite", never a goal's colour.
