// Where the label of a card or of the main chart goes, with no DOM (docs/specs/design/charts.md, "Reading a chart with
// the mouse"): beside what is pointed at, never over it, and never out of the card.
export interface Spot {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Size = Pick<Spot, 'width' | 'height'>;

/** How far it keeps from what is pointed at, and from the card's edge; a place on a line has a dot round it. */
const GAP = 12;
const ROUND = 5;
const EDGE = 6;

const keep = (n: number, size: number, room: number) => Math.max(EDGE, Math.min(room - size - EDGE, n));
const shared = (a: Spot, b: Spot): number => {
  const across = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const down = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return across > 0 && down > 0 ? across * down : 0;
};

/**
 * `marks` are the places of what is pointed at, the one under the mouse first: a day has two on a card with "So far".
 * To the right of it, else to the left, else over it or under it; kept inside, the first that covers none of them.
 * `beside` keeps it at one height while it is at a side, so it doesn't go up and down with a line.
 */
export function placeLabel(
  marks: readonly Spot[],
  label: Size,
  room: Size,
  beside?: number,
): { left: number; top: number } {
  const [here] = marks;
  if (!here) return { left: EDGE, top: EDGE };
  const right = Math.max(...marks.map((m) => m.left + m.width));
  const left = Math.min(...marks.map((m) => m.left));
  const highest = Math.min(...marks.map((m) => m.top));
  const middle = here.left + here.width / 2 - label.width / 2;
  const lowest = Math.max(...marks.map((m) => m.top + m.height));
  const tries = [
    [right + GAP, beside ?? here.top],
    [left - GAP - label.width, beside ?? here.top],
    [middle, here.top - GAP - label.height],
    [middle, here.top + here.height + GAP],
    [middle, highest - GAP - label.height],
    [middle, lowest + GAP],
  ].map(([x, y]) => ({ ...label, left: keep(x!, label.width, room.width), top: keep(y!, label.height, room.height) }));
  const seen = marks.map((m): Spot => {
    const [width, height] = [m.width + 2 * ROUND, m.height + 2 * ROUND];
    return { left: m.left - ROUND, top: m.top - ROUND, width, height };
  });
  const covered = tries.map((spot) => seen.reduce((sum, m) => sum + shared(spot, m), 0));
  const { left: x, top } = tries[covered.indexOf(Math.min(...covered))]!;
  return { left: x, top };
}
