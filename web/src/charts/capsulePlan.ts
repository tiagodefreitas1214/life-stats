// Where each capsule of an amount goes, with no DOM (docs/specs/design.md, "Amounts that add up"): from zero, as tall as
// it is worth, the goal's line of dots across them and the soft band of "stay between". The cards and the main chart
// draw the same plan, each in its own size.
import type { Capsule } from '../stats/amounts';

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
  /** "Stay between", from one value to the other. */
  band: Box[];
}

/** The app's own numbers: how much of its place a capsule takes, and the narrowest one there is. */
export const CAPSULE = { share: 0.64, least: 3 } as const;

/** How many fit in a width, each at its narrowest with a gap beside it. */
export const capsulesIn = (width: number): number => Math.floor(width / (CAPSULE.least + 1));

interface Room {
  width: number;
  height: number;
  /** The widest a capsule gets, however few there are. */
  widest: number;
}

export function capsulePlan(capsules: readonly Capsule[], { width, height, widest }: Room): CapsulePlan {
  const step = width / capsules.length;
  const wide = Math.min(widest, Math.max(step * CAPSULE.share, Math.min(CAPSULE.least, step - 1)));
  const all = capsules.flatMap((c) => [c.value ?? 0, c.line?.goal ?? 0, c.line?.high ?? 0]);
  const [lo, hi] = [Math.min(0, ...all), Math.max(0, ...all)];
  const span = hi - lo || 1;
  const y = (v: number) => 1 + (height - 1) * (1 - (v - lo) / span);
  const base = y(0);

  const marks = capsules.map(({ value, line, past }, i) => {
    if (value === null) return null;
    const middle = (i + 0.5) * step;
    if (Math.abs(value) < 1e-9) {
      const r = Math.min(3, wide / 2);
      return { x: middle - r, y: base - 2 * r, width: 2 * r, height: 2 * r, zero: true };
    }
    // A small amount is a whole circle, but it never touches a line it hasn't reached.
    const long = Math.abs(y(value) - base);
    const reach = line && !past && line.goal * value > 0 ? Math.abs(y(line.goal) - base) - 2 : Infinity;
    const tall = Math.max(long, Math.min(wide, reach), 2);
    return { x: middle - wide / 2, y: value > 0 ? base - tall : base, width: wide, height: tall, zero: false };
  });

  let line = '';
  const band: Box[] = [];
  let at: number | null = null;
  capsules.forEach((c, i) => {
    if (!c.line) {
      at = null;
      return;
    }
    const [x, top] = [i * step, y(c.line.goal)];
    // A goal that stays the same is one stretch; one that changes steps.
    line += at === c.line.goal ? `H${round(x + step)}` : `M${round(x)} ${round(top)}H${round(x + step)}`;
    at = c.line.goal;
    if (c.line.high === null) return;
    const upper = y(c.line.high);
    line += `M${round(x)} ${round(upper)}H${round(x + step)}`;
    at = null;
    band.push({ x, y: upper, width: step, height: top - upper });
  });
  return { step, base, y, marks, line, band };
}

export const round = (n: number): number => Math.round(n * 100) / 100;
