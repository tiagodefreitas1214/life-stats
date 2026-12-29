// A month without a goal, filled like water as high as its days were, with their shape
// (docs/specs/design/stats-patterns.md, "Months at a glance"): in the cells of the panel, in its key and in the "i"
// that explains it. Its place says its size and --cat.
import { wavePath, WAVE } from './wave';

export function Water({ points }: { points: readonly number[] }) {
  const { line, area } = wavePath(points);
  return (
    <svg viewBox={`0 0 ${WAVE.width} ${WAVE.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className="water" d={area} />
      <path className="water-top" d={line} />
    </svg>
  );
}
