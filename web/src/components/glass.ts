// The shape of a circle filled from its floor, like a glass (design/charts.md, "Levels"): the path of what is inside,
// with no DOM. The outline is its own circle, drawn by whoever uses it.

const two = (n: number) => String(Math.round(n * 100) / 100);

/** What fills a circle at (cx, cy) up to `fill` of its height, 0 to 1. Empty is no path at all. */
export function glassPath(cx: number, cy: number, r: number, fill: number): string {
  if (fill <= 0) return '';
  if (fill >= 1)
    return `M${two(cx - r)} ${two(cy)}a${two(r)} ${two(r)} 0 1 0 ${two(2 * r)} 0a${two(r)} ${two(r)} 0 1 0 ${two(-2 * r)} 0Z`;
  const y = cy + r - 2 * r * fill;
  const half = Math.sqrt(r * r - (y - cy) ** 2);
  return `M${two(cx - half)} ${two(y)}A${two(r)} ${two(r)} 0 ${fill > 0.5 ? 1 : 0} 0 ${two(cx + half)} ${two(y)}Z`;
}
