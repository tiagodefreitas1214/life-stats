// Positions (ADR 0013): every `position` is REAL and fractional. A row moved or added is placed between its new
// neighbours, so a move writes one row, and two devices reordering offline each write only the rows they moved:
// sync keeps both moves instead of one renumbering overwriting the other.
// - Halfway between two neighbours; one less than the first; one more than the last; 0 in an empty group.
// - When a gap has no room left (halfway equals a neighbour, after dozens of moves into the same gap, or two equal
//   neighbours), the group is renumbered 0, 1, 2… in one transaction. That is the only time a move writes many rows.
// - Equal positions (two devices placing into the same gap offline) are ordered by id, so every device shows the
//   same order.

export interface Placed {
  id: string;
  position: number;
}

/** Rows in their order: by position, then by id when two positions are equal. */
export function inOrder<T extends Placed>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The position between `before` and `after` (null: no neighbour on that side), or null when there is no room. */
export function positionBetween(before: number | null, after: number | null): number | null {
  if (before === null && after === null) return 0;
  if (before === null) return after! - 1;
  if (after === null) return before + 1;
  const half = before + (after - before) / 2;
  return half > before && half < after ? half : null;
}

/**
 * What to write so `id` lands at `index` among `others` (the rest of its group, `id` left out): one change, or, when
 * the gap has no room left, every row of the group renumbered 0, 1, 2… with `id` at `index`.
 */
export function place(others: readonly Placed[], index: number, id: string): Placed[] {
  const rest = inOrder(others.filter((r) => r.id !== id));
  const at = Math.max(0, Math.min(index, rest.length));
  const position = positionBetween(rest[at - 1]?.position ?? null, rest[at]?.position ?? null);
  if (position !== null) return [{ id, position }];
  const ids = [...rest.slice(0, at).map((r) => r.id), id, ...rest.slice(at).map((r) => r.id)];
  return ids.map((rowId, i) => ({ id: rowId, position: i }));
}
