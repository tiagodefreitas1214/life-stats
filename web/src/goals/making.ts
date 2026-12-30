// What is offered to whoever makes a goal, or gives one more time (docs/specs/design/goals.md, "Making a goal"): the last days,
// counted from the day it starts, and a few tags.
import { addDays } from '../metrics/calendar';
import { TAG_GROUPS } from '../model/tags';
import type { Day } from '../model/types';
import { MAKING } from './numbers';
import { addMonths } from './term';

export type LastDay = { day: Day } & ({ is: 'months'; months: number } | { is: 'yearEnd'; year: number });

/**
 * The last days on offer. The term starts on `first`, or today when that is over: 3 months from 1 January end on 31 March. The
 * end of the year is this one's, or the next one's once the nearest of the others is already past it.
 */
export const lastDays = (first: Day, today: Day): LastDay[] => daysAfter(first > today ? first : today, MAKING.months);

/** The new last days for a goal that is out of time: its time starts to run again today. */
export const newLastDays = (today: Day): LastDay[] => daysAfter(today, MAKING.moreMonths);

function daysAfter(from: Day, inMonths: readonly number[]): LastDay[] {
  const months = inMonths.map((n) => ({ is: 'months' as const, months: n, day: addDays(addMonths(from, n), -1) }));
  const endOf = (year: number) => ({ is: 'yearEnd' as const, year, day: `${String(year).padStart(4, '0')}-12-31` });
  const year = Number(from.slice(0, 4));
  return [...months, endOf(year).day > months[0]!.day ? endOf(year) : endOf(year + 1)];
}

/**
 * The tags in view: those the user has most on their events and goals, `used` naming each as many times as it is had, then the
 * first of the groups that none of them is in.
 */
export function offeredTags(used: readonly string[]): string[] {
  const times = new Map<string, number>();
  for (const tag of used) times.set(tag, (times.get(tag) ?? 0) + 1);
  const most = [...times.keys()].sort((a, b) => times.get(b)! - times.get(a)!).slice(0, MAKING.tags);
  const others = TAG_GROUPS.filter((g) => !g.tags.some((tag) => most.includes(tag))).map((g) => g.tags[0]!);
  return [...most, ...others].slice(0, MAKING.tags);
}
