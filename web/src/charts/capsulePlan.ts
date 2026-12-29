// Where each capsule of an amount goes, with no DOM (docs/specs/design/charts.md, "Amounts that add up"): from zero, as
// tall as it is worth, the goal's line of dots across them and the soft band of "stay between". The cards and the main
// chart draw the same plan, each in its own size.
import type { GoalLine } from '../stats';
import type { Capsule, SoFar } from '../stats/amounts';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CapsulePlan {
  /** How wide each one's place is. */
  step: number;
  /** Where zero is, and where any other value is. */
  base: number;
  y: (v: number) => number;
  /** A capsule, a small dot on the floor for a 0, or null with nothing logged. */
  marks: ((Box & { zero: boolean }) | null)[];
  /** The line of dots at the goal, a path; '' without one. */
  line: string;
  /** The ideal's own, drawn on the main chart only. */
  ideal: string;
  /** "Stay between", from one value to the other. */
  band: Box[];
  /** Levels: what is drawn in place of the capsules, each `marks` still the whole of a column (columnPlan.ts). */
  columns?: ColumnPaths;
}

/** The parts of every column, a path for each level. */
export interface ColumnPaths {
  /** All of them in the whole colour: what stays of it round the paler ones is their outline. */
  whole: string;
  /** Inside it, the paler parts of each level; the tone null is the card's own colour, an empty part. */
  inside: { tone: number | null; path: string }[];
}

/** The app's own numbers: how much of its place a capsule takes, and the narrowest and the lowest one there is. */
export const CAPSULE = { share: 0.64, least: 3, low: 2 } as const;

/** How many fit in a width, each at its narrowest with a gap beside it. */
export const capsulesIn = (width: number): number => Math.floor(width / (CAPSULE.least + 1));

interface Room {
  width: number;
  height: number;
  /** The widest a capsule gets, however few there are. */
  widest: number;
  /** From where to where the height goes, for a chart with an axis; else as high as its tallest. */
  scale?: { lo: number; hi: number };
}

export function capsulePlan(capsules: readonly Capsule[], { width, height, widest, scale }: Room): CapsulePlan {
  const step = width / capsules.length;
  const wide = Math.min(widest, Math.max(step * CAPSULE.share, Math.min(CAPSULE.least, step - 1)));
  const all = capsules.flatMap((c) => [c.value ?? 0, c.line?.goal ?? 0, c.line?.high ?? 0]);
  const { lo, hi } = scale ?? { lo: Math.min(0, ...all), hi: Math.max(0, ...all) };
  const span = hi - lo || 1;
  const y = (v: number) => 1 + (height - 1) * (1 - (v - lo) / span);
  const base = y(0);

  const marks = capsules.map(({ value }, i) => {
    if (value === null) return null;
    const middle = (i + 0.5) * step;
    if (Math.abs(value) < 1e-9) {
      const r = Math.min(3, wide / 2);
      return { x: middle - r, y: base - 2 * r, width: 2 * r, height: 2 * r, zero: true };
    }
    // Exactly as tall as it is worth, however low, and never so low that it is taken for a 0.
    const tall = Math.max(Math.abs(y(value) - base), CAPSULE.low);
    return { x: middle - wide / 2, y: value > 0 ? base - tall : base, width: wide, height: tall, zero: false };
  });

  /** Across the places that have this number: one that stays the same is one stretch, and one that changes steps. */
  const across = (pick: (line: GoalLine) => number | null): string => {
    let d = '';
    let before: number | null = null;
    capsules.forEach((c, i) => {
      const v = c.line && pick(c.line);
      if (v !== null)
        d += before === v ? `H${round((i + 1) * step)}` : `M${round(i * step)} ${round(y(v))}H${round((i + 1) * step)}`;
      before = v;
    });
    return d;
  };
  const band = capsules.flatMap(({ line }, i): Box[] =>
    line && line.high !== null
      ? [{ x: i * step, y: y(line.high), width: step, height: y(line.goal) - y(line.high) }]
      : [],
  );
  return {
    step,
    base,
    y,
    marks,
    line: across((l) => l.goal) + across((l) => l.high),
    ideal: across((l) => l.ideal),
    band,
  };
}

/** "So far", the total growing: its line, what is under it, and where its goal and its ideal are. */
export interface GrowPlan {
  step: number;
  y: (v: number) => number;
  path: string;
  area: string;
  goal: number | null;
  ideal: number | null;
}

/** From zero where its first day begins, each day's total at the day's end. */
export function growPlan({ points, line }: SoFar, { width, height, scale }: Omit<Room, 'widest'>): GrowPlan {
  const step = width / points.length;
  const totals = points.flatMap((p) => (p.total === null ? [] : [p.total]));
  const first = Math.max(
    0,
    points.findIndex((p) => p.total !== null),
  ); // the metric may have begun later than the range
  const lo = scale?.lo ?? Math.min(0, ...totals);
  const hi = scale?.hi ?? Math.max(line?.goal ?? 0, ...totals, lo + 1e-9);
  // With an axis its numbers are where they say; without one, the line keeps clear of the edge.
  const edge = scale ? 0 : 2;
  const y = (v: number) => edge + (height - 2 * edge) * (1 - (v - lo) / (hi - lo));
  const left = round(first * step);
  const path = totals.reduce(
    (d, v, i) => d + `L${round((first + i + 1) * step)} ${round(y(v))}`,
    `M${left} ${round(y(0))}`,
  );
  const at = (v: number | null | undefined) => (v === null || v === undefined ? null : round(y(v)));
  return { step, y, path, area: `${path}V${round(y(lo))}H${left}Z`, goal: at(line?.goal), ideal: at(line?.ideal) };
}

export const round = (n: number): number => Math.round(n * 100) / 100;
