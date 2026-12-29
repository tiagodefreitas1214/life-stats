// The surface of the water in a month's cell (docs/specs/design/stats-patterns.md, "Months at a glance"), with no DOM:
// a soft line through its points, from one side of the cell to the other. Never out of sight: a cell that is almost
// empty has a little at the bottom, and a full one shows its surface.
export const WAVE = { width: 70, height: 60, lowest: 0.05, highest: 0.97 };

const round = (n: number) => Math.round(n * 10) / 10;

/** `points` are heights from 0 to 1, left to right; one alone is a flat surface. */
export function wavePath(points: readonly number[]): { line: string; area: string } {
  const { width, height, lowest, highest } = WAVE;
  const list = points.length === 1 ? [points[0]!, points[0]!] : points;
  const at = list.map((p, i): [number, number] => [
    round((i * width) / (list.length - 1)),
    round(height * (1 - Math.max(lowest, Math.min(highest, p)))),
  ]);
  const line = at.reduce((d, [x, y], i) => {
    if (!i) return `M0 ${y}`;
    const [px, py] = at[i - 1]!;
    const middle = round((px + x) / 2);
    return d + `C${middle} ${py} ${middle} ${y} ${x} ${y}`;
  }, '');
  return { line, area: `${line}V${height}H0Z` };
}
