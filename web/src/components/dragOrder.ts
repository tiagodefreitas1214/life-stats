// Putting things in order by dragging (step 5.9d), the rules with no DOM: where a row dragged to a point lands among
// the rows and groups on screen, whether that changes anything, and how fast the page scrolls near the window's top
// or bottom edge. useDragOrder.ts runs them on Pointer Events, for the mouse and touch alike; the ↑ ↓ buttons stay
// for the keyboard. Every box is in the window's coordinates (getBoundingClientRect), as the pointer's.

export interface Box {
  top: number;
  bottom: number;
}
/** A row that can be dragged and dropped before: its id and the group it is in (a metric's category). */
export interface Slot extends Box {
  id: string;
  group: string;
}
/** A group rows can be dropped in: a category, its head and its rows; one with no rows is still a place to drop. */
export interface Group extends Box {
  id: string;
}
/** Where a drop lands: in `group`, just before `before` (null: at its end). */
export interface Drop {
  group: string;
  before: string | null;
}

/** A drag starts once the pointer has moved this far from where it went down, so a tap on the handle is no drag. */
export const DRAG_START_PX = 6;
/** How near the window's top or bottom the page starts to scroll while dragging. */
export const EDGE_PX = 56;
/** The page's fastest scroll per frame, right at the edge. */
export const EDGE_SPEED = 18;

/** The group nearest to `y`: the one under it, else the one whose edge is closest. */
function nearest(groups: readonly Group[], y: number): Group {
  const under = groups.find((g) => y >= g.top && y <= g.bottom);
  if (under) return under;
  const distance = (g: Group) => (y < g.top ? g.top - y : y - g.bottom);
  return groups.reduce((best, g) => (distance(g) < distance(best) ? g : best));
}

/**
 * Where `dragged`, held at `y`, lands: in the group under the pointer (the nearest one between groups), just before
 * the first of that group's other rows whose middle is below `y`; past them all, at its end. Null with no group.
 */
export function dropAt(y: number, slots: readonly Slot[], groups: readonly Group[], dragged: string): Drop | null {
  if (!groups.length) return null;
  const group = nearest(groups, y);
  const next = slots.find((s) => s.group === group.id && s.id !== dragged && y < (s.top + s.bottom) / 2);
  return { group: group.id, before: next?.id ?? null };
}

/** True when the drop leaves `dragged` where it is: in its own group, before the row already after it. */
export function isSamePlace(drop: Drop, slots: readonly Slot[], dragged: string): boolean {
  const own = slots.filter((s) => s.group === drop.group);
  const i = own.findIndex((s) => s.id === dragged);
  if (i < 0) return false;
  return (own[i + 1]?.id ?? null) === drop.before;
}

/**
 * How far to scroll the page this frame for a pointer at `y` in a window `height` tall: up (negative) near the top,
 * down near the bottom, faster nearer the edge, and not at all elsewhere.
 */
export function edgeScroll(y: number, height: number, edge = EDGE_PX, speed = EDGE_SPEED): number {
  if (height <= 2 * edge) return 0;
  if (y < edge) return -Math.ceil((speed * (edge - Math.max(y, 0))) / edge);
  if (y > height - edge) return Math.ceil((speed * (Math.min(y, height) - (height - edge))) / edge);
  return 0;
}
