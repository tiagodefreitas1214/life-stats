// What the "i" of How your metrics move together explains (stats/explain.ts has the rest): the drawing of the pair that
// is shown, and the grid of all pairs while it is open.
import { TWO, type Explained } from '../stats/explain';
import { answersOf, groupsOf, measureOf } from './groups';
import { isEnough, type Columns, type PairFacts } from './pairs';
import { linesOf, type View } from './PairViews';

export const GRID: Explained = { kind: 'pairs', says: ['square', 'stronger', 'twoColours'] };

/** The drawing of a pair; none where there is none: no day with both, or a metric with too few for a line. */
export function explainPair(f: PairFacts, cols: Columns, view: View): Explained | null {
  if (!f.n || (f.a === f.b && !f.lag)) return null;
  const m = measureOf(f.b, f.ys);
  const answers = answersOf(f.a, f.xs);
  const shown = isEnough(f) ? view : 'days';
  if (shown === 'time') return linesOf(f, cols) ? TWO : null;
  if (shown === 'days') {
    // Over answers there is no trend: the days with the same ones are packed together, and over the first metric's, where
    // the second one is a number, each group has its average.
    const rows = m.kind === 'share' && answersOf(f.b, f.ys) !== null;
    return answers || rows
      ? { kind: 'blocks', says: ['eachDot', 'whereItIs', 'moreDots', ...(rows ? [] : ['shortLine'])] }
      : { kind: 'days', says: ['eachDot', 'whereItIs', 'trend', 'nearTheLine'] };
  }
  if (answers) return { kind: 'sides', says: ['sameAnswer', 'compareHeight'] };
  // The middle half of a yes or no isn't anything: only an average has its band.
  const band = groupsOf(f, m, answers).every((g) => g.half) ? ['halfOfDays'] : [];
  return { kind: 'groups', says: ['split', 'groupDot', ...band] };
}
