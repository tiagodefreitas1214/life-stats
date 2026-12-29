// Year goals for the tests: one said in a line, and made-up ones by the thousand, from a seed. Each made-up one is a goal
// the validator accepts (goals/validate.test.ts holds them to it): every kind, terms from one day to five years or with
// no last day, first days on the 29th to the 31st and in leap years, days written out of order, and sums that go down.
import { addDays, daysFrom } from '../metrics/calendar';
import type { YearGoalDef } from '../goals/defs';
import type { Day, Flag, GoalEntryRow, GoalItemRow, YearGoalKind, YearGoalRow } from '../model/types';
import { makeRows, type RowMaker } from '../model/rows';
import type { YearGoalWorld } from '../repository/yearGoals';
import type { AnyWrite } from '../repository/writes';

const PROFILE = '3c1f5a52-6c1e-4d0f-9a53-0d6a4c1f7b10';
/** Rows made one after another, a second apart, so what was written first is known. */
export function goalRows(from = '2026-12-01T08:00:00.000Z'): () => RowMaker {
  let at = Date.parse(from);
  return () => makeRows(PROFILE, new Date((at += 1000)).toISOString());
}

/** What a goal's plan reads, with only these goals in it: for the planners alone, with no repository. */
export function goalWorld(defs: readonly YearGoalDef[], today: Day, now = '2027-01-01T08:00:00.000Z'): YearGoalWorld {
  return {
    goals: defs.map((d) => d.goal),
    entries: defs.flatMap((d) => d.entries),
    items: defs.flatMap((d) => d.items),
    changes: [],
    requests: [],
    events: [],
    tags: [],
    links: [],
    today,
    now,
    profileId: PROFILE,
    deviceId: '9f0c7f53-6df0-4c8c-9b52-6d3c8d9d7a11',
  };
}

const HELD = {
  year_goals: 'goals',
  goal_entries: 'entries',
  goal_items: 'items',
  goal_changes: 'changes',
  erase_requests: 'requests',
  events: 'events',
  tags: 'tags',
  event_tags: 'links',
} as const;
/** That world with a plan's rows written in it, a second later. */
export function written(w: YearGoalWorld, writes: readonly AnyWrite[]): YearGoalWorld {
  const next = structuredClone(w) as unknown as Record<string, { id: string }[]>;
  for (const write of writes) {
    const list = next[HELD[write.table as keyof typeof HELD]]!;
    if ('insert' in write) list.push(structuredClone(write.insert) as { id: string });
    else
      Object.assign(
        list.find((r) => r.id === write.id)!,
        write.set,
      );
  }
  return { ...(next as unknown as YearGoalWorld), now: new Date(Date.parse(w.now) + 1000).toISOString() };
}

/** A goal in a line: its kind, its columns, and what was written in it, in that order ([day, amount], or [item, day]). */
export function yearGoal(
  kind: YearGoalKind,
  over: Partial<YearGoalRow> = {},
  written: readonly (readonly [string, number | string | null])[] = [],
  next = goalRows(),
): YearGoalDef {
  const goal = next().yearGoal(kind, 'A goal', '2027-01-01', { last_day: '2027-12-31', ...over });
  const entries: GoalEntryRow[] = [];
  const items: GoalItemRow[] = [];
  for (const [what, much] of written) {
    if (kind === 'checklist') items.push(next().goalItem(goal.id, what, items.length, { done_on: much as Day | null }));
    else entries.push(next().goalEntry(goal.id, what, much as number));
  }
  return { goal, entries, items };
}

/** The first days that go wrong if a month isn't counted with care, and some that don't. */
const FIRST_DAYS = ['2027-01-01', '2027-01-29', '2027-01-30', '2027-01-31', '2028-02-29', '2027-08-31', '2028-12-31'];
/** How long a term is, in days: one to three, a few weeks, about three months, a year, five years. */
const LENGTHS = [1, 2, 3, 7, 15, 40, 89, 90, 91, 92, 93, 120, 365, 366, 800, 1826];

/** A made-up goal the validator accepts. `random` gives numbers from 0 to 1, as demo/random.ts does. */
export function randomYearGoal(random: () => number, next = goalRows()): YearGoalDef {
  const whole = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
  const oneOf = <T>(list: readonly T[]): T => list[whole(0, list.length - 1)]!;
  const chance = (p: number) => random() < p;

  const kind = oneOf(['sum', 'sum', 'value', 'value', 'average', 'checklist', 'once'] as const);
  const counts = kind === 'value' ? oneOf(['end', 'any'] as const) : null;
  const needsEnd = kind === 'average' || counts === 'end';
  const first = chance(0.5) ? oneOf(FIRST_DAYS) : addDays('2026-06-01', whole(0, 1200));
  const last = needsEnd || chance(0.8) ? addDays(first, oneOf(LENGTHS) - 1) : null;
  const span = last === null ? 700 : daysFrom(first, last);
  const day = () => addDays(first, whole(0, span));

  const over: Partial<YearGoalRow> = {
    first_day: first,
    last_day: last,
    checked_on: addDays(first, whole(-40, 40)),
    on_timeline: whole(0, 1) as Flag,
    abandoned_on: chance(0.15) ? addDays(first, whole(0, span + 60)) : null,
    reminders: last === null || kind === 'once' ? 'none' : oneOf(['none', 'half', 'thirds', 'quarters'] as const),
  };
  if (over.reminders !== 'none' && chance(0.3)) over.reminders_from = day();

  if (kind === 'once') {
    if (chance(0.5)) over.done_on = day();
    if (over.done_on && chance(0.5)) over.done_words = 'I ran a marathon';
    return yearGoal(kind, over, [], next);
  }
  if (kind === 'checklist') {
    const items = Array.from({ length: whole(1, 9) }, (_, i) => [`Item ${i + 1}`, chance(0.5) ? day() : null] as const);
    if (chance(0.5)) over.target = whole(1, items.length);
    return yearGoal(kind, over, items, next);
  }

  const time = chance(0.2) ? oneOf(['ms', 'hm'] as const) : null;
  const decimals = time ? 0 : whole(0, 3);
  const unit = (n: number) => Number((n / 10 ** decimals).toFixed(decimals)); // a whole number of the smallest unit
  over.decimals = decimals;
  over.time_format = time;
  if (!time && chance(0.6)) over.unit = oneOf(['km', '€', 'books']);
  const target = whole(kind === 'sum' ? 1 : time ? 20 : -50, 400);
  over.target = unit(target);
  let amount: () => number;
  if (kind === 'sum') {
    const step = Math.max(1, Math.round(target / whole(1, 14)));
    amount = () => (chance(0.2) ? -1 : 1) * whole(1, step * 2);
  } else {
    const way = oneOf(['up', 'down'] as const);
    over.direction = way;
    amount = () => Math.max(time ? 0 : -1000, target + whole(-20, 20));
    if (counts) over.counts = counts;
    if (counts === 'end' || (counts && chance(0.5)))
      over.start_value = unit(way === 'up' ? Math.max(time ? 0 : -1e6, target - whole(1, 20)) : target + whole(1, 300));
  }
  const entries = Array.from({ length: whole(0, 14) }, () => [day(), unit(amount())] as const);
  return yearGoal(kind, over, entries, next);
}
