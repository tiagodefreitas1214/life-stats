// Levels by week, month or year, with no DOM (docs/specs/design/charts.md, "Levels"): a column as high as its days, in
// one part for each level, the strongest on top. Where the first level is "nothing" its days are left out; elsewhere it
// is something that happened, an empty part at the bottom. It is all read at the range's end, once for the whole
// drawing, so a tone is the same level in every column.
import { goalOn, levelsOn, noneLevelOn } from '../metrics/defs';
import { isFirstNothing, partTone } from '../metrics/levels';
import type { Day } from '../model/types';
import { levelNameOf, type DayValues, type Shown } from '../stats';

export interface ColumnLevel {
  score: number;
  name: string;
  /** How much of the colour it has, 0 to 1; null for the first level where it is something that happened: outlined. */
  tone: number | null;
}

export interface LevelParts {
  /** From the bottom of the column to its top. */
  levels: ColumnLevel[];
  /** The name of the first level where it is "nothing", so none of its days are in the columns. */
  nothing: string | null;
  /** Under "none at all": the colour of a limit passed. */
  slips: boolean;
  /** Of each day, the part it is in; null for one that is in none. */
  partOf: (number | null)[];
}

/** The parts the levels of a range are drawn in, and which of them each of its days is in. */
export function levelParts(s: Shown, dv: DayValues, to: Day): LevelParts {
  const { def } = s;
  const none = noneLevelOn(def, to);
  const nothing = isFirstNothing(def, to);
  // Those in use at the end, and any that a day was logged with. A day is "nothing" by the levels of its own time.
  const scores = new Set(levelsOn(def, to).flatMap((l) => (nothing && l === none ? [] : [l.score])));
  dv.v.forEach((v, i) => {
    if (v !== null && !(nothing && dv.yes[i] !== 1)) scores.add(v);
  });
  const sorted = [...scores].sort((a, b) => a - b);
  const empty = nothing ? 0 : 1;
  const levels = sorted.map((score, i): ColumnLevel => ({
    score,
    name: levelNameOf(s, score, to),
    tone: i < empty ? null : partTone(i - empty, sorted.length - empty),
  }));
  return {
    levels,
    nothing: nothing ? (none?.name ?? '') : null,
    slips: goalOn(def, to)?.direction === 'none',
    partOf: dv.v.map((v, i) => (v === null || (nothing && dv.yes[i] !== 1) ? null : sorted.indexOf(v))),
  };
}
