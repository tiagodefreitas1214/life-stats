// The rules of the app's calendar (design.md, "The calendar"), with no DOM: the weeks a month is drawn in, where each key
// goes, which days and months can be chosen, and where it opens beside its button. A day is 'YYYY-MM-DD' and a month
// 'YYYY-MM', and every step is on the calendar, so no change of the clocks moves one.
import type { Day } from '../model/types';
import { addDays, firstOfMonth, lastOfMonth, monthOf, weekdayIndex } from '../util';

/** The first and the last day that can be chosen; without one, that side has no end. */
export interface Limits {
  min?: Day | undefined;
  max?: Day | undefined;
}

export const canChoose = (day: Day, { min, max }: Limits): boolean => (!min || day >= min) && (!max || day <= max);

/** `day`, or the nearest one that can be chosen. */
export const nearest = (day: Day, { min, max }: Limits): Day => (max && day > max ? max : min && day < min ? min : day);

/** True when some day of `month` can be chosen. */
export const monthHasDays = (month: string, { min, max }: Limits): boolean =>
  (!min || month >= monthOf(min)) && (!max || month <= monthOf(max));

/**
 * The weeks of a month, from Monday to Sunday. Before its first day come the last days of the month before, which are
 * only there to be seen; after its last day there is nothing.
 */
export function weeksOf(month: string): (Day | null)[][] {
  const first = firstOfMonth(month + '-01');
  const last = lastOfMonth(first);
  const weeks: (Day | null)[][] = [];
  for (let monday = addDays(first, -weekdayIndex(first)); monday <= last; monday = addDays(monday, 7))
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(monday, i);
        return day <= last ? day : null;
      }),
    );
  return weeks;
}

/** The same day `n` months later (earlier when negative), or that month's last day when it is shorter. */
export function addMonths(day: Day, n: number): Day {
  const at = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + n;
  const month = `${String(Math.floor(at / 12)).padStart(4, '0')}-${String((at % 12) + 1).padStart(2, '0')}`;
  const last = lastOfMonth(month + '-01');
  const same = `${month}-${day.slice(8)}`;
  return same > last ? last : same;
}

/** The month `n` after (before when negative). */
export const nextMonth = (month: string, n: number): string => monthOf(addMonths(month + '-01', n));

/**
 * The months on screen: the one with `day`, or two side by side, moved as little as they can from `first` to hold it. No
 * month without a day to choose takes the place of one that has some, and with only one of those there is only one.
 */
export function monthsShown(first: string, day: Day, limits: Limits, wide: boolean): string[] {
  const month = monthOf(day);
  const has = (m: string) => monthHasDays(m, limits);
  if (!wide || !(has(nextMonth(month, 1)) || has(nextMonth(month, -1)))) return [month];
  let left = month < first ? month : month > nextMonth(first, 1) ? nextMonth(month, -1) : first;
  if (!has(nextMonth(left, 1))) left = nextMonth(left, -1);
  else if (!has(left)) left = nextMonth(left, 1);
  return [left, nextMonth(left, 1)];
}

/** Where a key goes from `day`, among the days that can be chosen; null for a key the calendar doesn't use. */
export function dayOfKey(key: string, shift: boolean, day: Day, limits: Limits): Day | null {
  const to = goes(key, shift, day);
  return to === null ? null : nearest(to, limits);
}

function goes(key: string, shift: boolean, day: Day): Day | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(day, -1);
    case 'ArrowRight':
      return addDays(day, 1);
    case 'ArrowUp':
      return addDays(day, -7);
    case 'ArrowDown':
      return addDays(day, 7);
    case 'PageUp':
      return addMonths(day, shift ? -12 : -1);
    case 'PageDown':
      return addMonths(day, shift ? 12 : 1);
    case 'Home':
      return addDays(day, -weekdayIndex(day));
    case 'End':
      return addDays(day, 6 - weekdayIndex(day));
    default:
      return null;
  }
}

/** The same among the twelve months of a year, drawn three in a row: Page Up and Page Down go by year. */
export function monthOfKey(key: string, day: Day, limits: Limits): Day | null {
  const by: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -3,
    ArrowDown: 3,
    PageUp: -12,
    PageDown: 12,
    Home: 1 - Number(day.slice(5, 7)),
    End: 12 - Number(day.slice(5, 7)),
  };
  const n = by[key];
  return n === undefined ? null : nearest(addMonths(day, n), limits);
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Between the calendar and its button, and between it and the window's edge, in px. */
const GAP = 6;
const EDGE = 8;

/**
 * Where something of `width` × `height` opens beside `opener`: under it, over it when only there is room for all of it,
 * or at its side in a low window. It is always whole inside the window, even if it has to cover the button.
 */
export function beside(
  opener: Box,
  { width, height }: { width: number; height: number },
  room: { width: number; height: number },
): { left: number; top: number } {
  const within = (at: number, size: number, of: number) => Math.max(EDGE, Math.min(at, of - EDGE - size));
  // From its left edge, or from its right one where that keeps more of it by the button.
  let left = opener.left + width <= room.width - EDGE ? opener.left : opener.right - width;
  let top = opener.bottom + GAP;
  if (top + height > room.height - EDGE) {
    const [over, before, after] = [opener.top - GAP - height, opener.left - GAP - width, opener.right + GAP];
    if (over >= EDGE) top = over;
    else if (before >= EDGE) left = before;
    else if (after + width <= room.width - EDGE) left = after;
  }
  return { left: within(left, width, room.width), top: within(top, height, room.height) };
}
