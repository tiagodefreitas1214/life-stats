// Where a menu opens on a laptop, with no DOM (design.md, "Menus"): always whole inside the window. Under its row where all
// of it fits there, over it where it fits there, else beside, at the height that keeps it inside, and never over the name.
// Only a window lower than the menu makes it scroll, and then the last choice in view is cut in half, so it shows that
// there is more.

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Between the menu and what opened it, and between it and the window's edge, in px. */
export const GAP = 6;
export const EDGE = 8;

export interface MenuAsked {
  /** What was pressed, and the end of it the menu keeps to: a name's start, or the "⋯"'s end. */
  opener: Box;
  from: 'name' | 'dots';
  /** The row's words, which the menu is never over as it opens under or over them. */
  row: Box;
  /** The name as it is written, and the name with the line under it: beside them it is over neither, where there is room. */
  name: Box;
  words: Box;
  menu: { width: number; height: number };
  /** The window; and what the bars leave of it, at the top and at the bottom. */
  room: { width: number; height: number; top: number; bottom: number };
}

export interface MenuPlace {
  side: 'under' | 'over' | 'beside';
  left: number;
  top: number;
}

export function placeMenu({ opener, from, row, name, words, menu, room }: MenuAsked): MenuPlace {
  const { width, height } = menu;
  const last = room.width - EDGE - width;
  const inside = (left: number) => Math.max(EDGE, Math.min(left, last));
  let [highest, lowest] = [Math.max(EDGE, room.top), Math.min(room.height - EDGE, room.bottom) - height];
  const [rowTop, rowBottom] = [Math.min(opener.top, row.top), Math.max(opener.bottom, row.bottom)];

  const start = inside(from === 'name' ? opener.left : opener.right - width);
  const [under, over] = [rowBottom + GAP, rowTop - GAP - height];
  if (under >= highest && under <= lowest) return { side: 'under', left: start, top: under };
  if (over >= highest && over <= lowest) return { side: 'over', left: start, top: over };

  // Beside it. With the bars in the way it goes over them: it is drawn over everything.
  if (lowest < highest) [highest, lowest] = [EDGE, room.height - EDGE - height];
  const top = Math.max(highest, Math.min(opener.top, lowest));
  const after = [words.right + GAP, name.right + GAP, words.left - GAP - width];
  const places = from === 'name' ? after : [opener.right + GAP, opener.left - GAP - width, ...after];
  const isOver = (left: number, { left: from, right: to }: Box) => left < to && left + width > from;
  const fits = places.filter((left) => left >= EDGE && left <= last);
  const left = fits.find((l) => !isOver(l, words)) ?? fits.find((l) => !isOver(l, name));
  // A name with no room beside it, in a low and narrow window: whole all the same. Its title says whose it is.
  return { side: 'beside', left: left ?? inside(name.right + GAP), top };
}

/**
 * How tall a menu is in `room` px: all of it, or, where it doesn't fit, as far as the middle of the last choice that can be
 * seen. `choices` are their tops and heights inside it.
 */
export function heightIn(room: number, height: number, choices: readonly { top: number; height: number }[]): number {
  if (height <= room) return height;
  const halves = choices.map((c) => c.top + c.height / 2).filter((middle) => middle <= room);
  return halves.at(-1) ?? room;
}
