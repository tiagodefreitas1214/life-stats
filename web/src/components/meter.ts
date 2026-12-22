// Where a goal bar's fill and ticks go, with no DOM: the bar runs to 125% of the goal or the ideal, whichever is
// further (or to `max`), with a tick at the goal and one at the ideal.
import type { Status } from '../stats';
import { fmt } from '../util';

/** What a goal bar draws: how far it got, the goal and the ideal, and how it stands. */
export interface MeterInput {
  value: number;
  goal: number;
  /** The ideal target's tick; null without one. */
  ideal: number | null;
  /** True for a limit to stay under: the ideal is the lower tick. */
  lower: boolean;
  status: Status;
  /** Where the bar ends; by default 125% of the goal or the ideal, whichever is further. */
  max?: number;
  /** A tick's label: the number by default; empty for none. */
  label?: (v: number) => string;
}

export interface Meter {
  /** The fill's width, as a CSS percentage. */
  fill: string;
  status: Status;
  marks: { cls: 'ok' | 'good'; at: string; label: string }[];
}

/** The bar for a goal, or null when there is nothing to measure against (a goal of 0 to reach, say). */
export function meterOf(m: MeterInput): Meter | null {
  const top = m.max ?? Math.max(m.goal, m.ideal ?? 0) * 1.25;
  if (!(top > 0)) return null;
  const pct = (v: number) => Math.max(0, Math.min(100, (v / top) * 100)).toFixed(1) + '%';
  const label = m.label ?? fmt;
  const marks: Meter['marks'] = [{ cls: 'ok', at: pct(m.goal), label: label(m.goal) }];
  if (m.ideal !== null) marks.push({ cls: 'good', at: pct(m.ideal), label: label(m.ideal) });
  return { fill: pct(m.value), status: m.status, marks };
}
