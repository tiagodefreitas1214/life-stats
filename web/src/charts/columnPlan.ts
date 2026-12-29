// Where each part of a column of levels goes, with no DOM (docs/specs/design/charts.md, "Levels"): as high as its days,
// one part over another with a little room between, each with a thin outline in the whole colour, so the palest is seen
// too. Every part of a level is in one path, whatever the number of columns. The cards and the main chart draw the same
// plan.
import type { Amounts, Capsule } from '../stats/amounts';
import { capsulePlan, round, type Box, type CapsulePlan } from './capsulePlan';

/** In pixels: between two parts, the outline, and how round a corner is. A very low part gives way to none of them. */
const GAP = 1.2;
const EDGE = 0.8;
const ROUND = 4;
/** Half of the dot of an empty one, at most, as a share of its place. */
const DOT = 0.16;

/** A box with round corners, as a path. */
function boxPath({ x, y, width, height }: Box, corner: number): string {
  const r = round(Math.min(corner, width / 2, height / 2));
  const [w, h] = [round(width - 2 * r), round(height - 2 * r)];
  const turn = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return `M${round(x + r)} ${round(y)}h${w}${turn(r, r)}v${h}${turn(-r, r)}h${-w}${turn(-r, -r)}v${-h}${turn(r, -r)}Z`;
}

/** The plan of what adds up: its capsules, or for levels their columns. */
export function amountsPlan(
  { capsules, parts }: { capsules: readonly Capsule[]; parts: Amounts['parts'] },
  room: Parameters<typeof capsulePlan>[1],
): CapsulePlan {
  const plan = capsulePlan(capsules, room);
  if (!parts) return plan;
  let whole = '';
  const inside = parts.levels.map(({ tone }) => ({ tone, path: '' }));
  plan.marks.forEach((m, i) => {
    if (!m || m.zero) return;
    let below = 0;
    parts.days[i]!.forEach((days, at) => {
      if (!days) return;
      const [foot, top] = [plan.y(below), plan.y(below + days)];
      below += days;
      const tall = foot - top;
      const gap = Math.min(GAP, tall / 3);
      const box = { x: m.x, y: top + gap / 2, width: m.width, height: tall - gap };
      const corner = Math.min(ROUND, m.width / 3);
      whole += boxPath(box, corner);
      const edge = Math.min(EDGE, box.height / 4, m.width / 6);
      if (parts.levels[at]!.tone === 1) return;
      const inner = { x: box.x + edge, y: box.y + edge, width: box.width - 2 * edge, height: box.height - 2 * edge };
      inside[at]!.path += boxPath(inner, corner - edge);
    });
  });
  // A column with nothing in it is a dot on the floor, small enough that a row of them doesn't join up.
  const marks = plan.marks.map((m) => {
    if (!m?.zero) return m;
    const r = Math.min(m.width / 2, plan.step * DOT);
    return { ...m, x: m.x + m.width / 2 - r, y: plan.base - 2 * r, width: 2 * r, height: 2 * r };
  });
  return { ...plan, marks, columns: { whole, inside: inside.filter((p) => p.path) } };
}
