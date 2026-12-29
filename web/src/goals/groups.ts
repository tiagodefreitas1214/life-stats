// The group a year goal is in, and since when: reached, abandoned, out of time or active, the first of them that is true;
// and the order the goals of a group are shown in (docs/specs/year-goals.md, "The four groups"). Worked out from the rows
// each time, never stored, so two devices agree as soon as their rows are together.
import type { Day } from '../model/types';
import { isJudgedAtTheEnd, type YearGoalDef } from './defs';
import { metOn } from './done';

export const GROUPS = ['active', 'out_of_time', 'reached', 'abandoned'] as const;
export type Group = (typeof GROUPS)[number];

/** A goal's group, and its day: reached, abandoned or ended on it; null while it is active. */
export interface Standing {
  group: Group;
  day: Day | null;
}

/** Whether the goal's last day is over. */
export const isOver = ({ goal }: YearGoalDef, today: Day): boolean => goal.last_day !== null && today > goal.last_day;

/**
 * The day the goal was reached; null when it wasn't. An average and a value at the end are judged once the last day is
 * over, and not at all when they were given up by then.
 */
export function reachedOn(def: YearGoalDef, today: Day): Day | null {
  const { goal } = def;
  if (isJudgedAtTheEnd(goal)) {
    if (!isOver(def, today)) return null;
    if (goal.abandoned_on !== null && goal.abandoned_on <= goal.last_day!) return null;
  }
  return metOn(def);
}

export function standingOf(def: YearGoalDef, today: Day): Standing {
  const reached = reachedOn(def, today);
  if (reached !== null) return { group: 'reached', day: reached };
  if (def.goal.abandoned_on !== null) return { group: 'abandoned', day: def.goal.abandoned_on };
  if (isOver(def, today)) return { group: 'out_of_time', day: def.goal.last_day };
  return { group: 'active', day: null };
}

/** The first made first: what decides between two that are otherwise the same. */
const byMade = (a: YearGoalDef, b: YearGoalDef) => {
  const [x, y] = [a.goal.created_at + a.goal.id, b.goal.created_at + b.goal.id];
  return x < y ? -1 : x > y ? 1 : 0;
};

/**
 * The goals of each group in their order: active, the nearest last day first and those without one after them; the rest,
 * the latest day first.
 */
export function goalsByGroup(defs: readonly YearGoalDef[], today: Day): Record<Group, YearGoalDef[]> {
  const out: Record<Group, YearGoalDef[]> = { active: [], out_of_time: [], reached: [], abandoned: [] };
  const day = new Map<YearGoalDef, Day>();
  for (const def of defs) {
    const at = standingOf(def, today);
    out[at.group].push(def);
    day.set(def, at.day ?? def.goal.last_day ?? '9999-99-99');
  }
  const compare = (a: YearGoalDef, b: YearGoalDef) => {
    const [x, y] = [day.get(a)!, day.get(b)!];
    return x < y ? -1 : x > y ? 1 : 0;
  };
  for (const group of GROUPS) {
    const way = group === 'active' ? 1 : -1;
    out[group].sort((a, b) => way * compare(a, b) || byMade(a, b));
  }
  return out;
}
