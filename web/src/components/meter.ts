// Where a goal bar's fill and ticks go, with no DOM: the bar runs to 125% of the target (or the floor, when there is
// no target), with a tick at the floor and one at the target.
import { goalNum, type Stat } from '../stats';
import { fmt } from '../util';

export interface Meter {
  /** The fill's width, as a CSS percentage. */
  fill: string;
  marks: { cls: 'ok' | 'good'; at: string; label: string }[];
}

/** The bar for a computeStat() result, or null when it has no goal to measure against. */
export function meterOf(s: Stat): Meter | null {
  const goal = s.goal;
  if (!goal) return null;
  const mark = goal.target !== null ? goal.target : goal.floor;
  if (!mark) return null;
  const max = mark * 1.25;
  const pct = (v: number) => Math.max(0, Math.min(100, (v / max) * 100)).toFixed(1) + '%';
  const label = (v: number) => fmt(goalNum(v, s.unitWord));
  const marks: Meter['marks'] = [];
  if (goal.floor !== null) marks.push({ cls: 'ok', at: pct(goal.floor), label: label(goal.floor) });
  if (goal.target !== null) marks.push({ cls: 'good', at: pct(goal.target), label: label(goal.target) });
  return { fill: pct(s.value || 0), marks };
}
