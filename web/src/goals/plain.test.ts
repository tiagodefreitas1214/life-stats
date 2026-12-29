// The group, the day a goal was reached and its pace, worked out a second time in the plainest way there is, and compared
// with the real one on thousands of made-up goals (testing/yearGoals.ts, a fixed seed), on days around everything that
// could decide them. The plain way walks the calendar day by day, with the numbers as they come: nothing of it is shared
// with the code it checks, only the rows.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { Day } from '../model/types';
import { goalRows, randomYearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { standingOf } from './groups';
import { paceOf } from './pace';
import { reminderDays, waitingFor } from './reminders';

const at = (day: Day) => new Date(`${day}T12:00:00Z`);
const written = (d: Date) => d.toISOString().slice(0, 10);
/** The next day, and the one `n` days on, one step at a time. */
const step = (day: Day, n = 1): Day => {
  const d = at(day);
  for (let i = 0; i < Math.abs(n); i++) d.setUTCDate(d.getUTCDate() + Math.sign(n));
  return written(d);
};
/** The last day of a month, by asking whether tomorrow is the 1st. */
const endsMonth = (day: Day) => at(step(day)).getUTCDate() === 1;

/** Whether a new month of the term starts on `day`: the first day's own number, or the month's last when it's shorter. */
const startsMonth = (first: Day, day: Day) => {
  const [n, of] = [at(day).getUTCDate(), at(first).getUTCDate()];
  return day > first && (n === of || (n < of && endsMonth(day)));
};

/** Every part of a term as the days it has, whole ones even past the last day. */
function plainParts(first: Day, last: Day) {
  let months = 0;
  for (let d = first; d <= last; d = step(d)) if (startsMonth(first, d)) months++;
  const byMonth = months >= 3;
  const parts: Day[][] = [[]];
  for (let d = first, i = 0; ; d = step(d), i++) {
    if (byMonth ? startsMonth(first, d) : i > 0 && i % 7 === 0) {
      if (d > last) break;
      parts.push([]);
    }
    parts.at(-1)!.push(d);
  }
  const share = parts.map((days) => days.filter((d) => d <= last).length / days.length);
  const all = share.reduce((a, b) => a + b, 0);
  /** The whole parts that ended more than a week before `day`. */
  const judged = (day: Day) => parts.filter((days, i) => share[i] === 1 && step(days.at(-1)!, 7) < day).length;
  return { all, judged };
}

const EPS = 1e-7;
/** What was written and still is, by the day it was done; on one day, as it was written. */
const inTerm = (def: YearGoalDef) =>
  def.entries.filter(
    (e) => !e.deleted_at && e.day >= def.goal.first_day && (!def.goal.last_day || e.day <= def.goal.last_day),
  );

function plainReached(def: YearGoalDef, today: Day): Day | null {
  const { goal } = def;
  const good = (n: number) => (goal.direction === 'down' ? n <= goal.target! + EPS : n >= goal.target! - EPS);
  const entries = inTerm(def);
  const days = [...new Set(entries.map((e) => e.day))].sort();
  const over = goal.last_day !== null && today > goal.last_day;
  const givenUp = goal.abandoned_on !== null && goal.last_day !== null && goal.abandoned_on <= goal.last_day;
  if (goal.kind === 'once') return goal.done_on;
  if (goal.kind === 'sum')
    return days.find((day) => good(entries.filter((e) => e.day <= day).reduce((n, e) => n + e.amount, 0))) ?? null;
  if (goal.kind === 'checklist') {
    const items = def.items.filter((i) => !i.deleted_at);
    const done = [...new Set(items.map((i) => i.done_on))].filter((d) => d !== null).sort();
    return (
      done.find((day) => items.filter((i) => i.done_on && i.done_on <= day).length >= (goal.target ?? items.length)) ??
      null
    );
  }
  if (goal.kind === 'value' && goal.counts === 'any')
    return days.find((day) => entries.some((e) => e.day === day && good(e.amount))) ?? null;
  if (!over || givenUp || !entries.length) return null;
  if (goal.kind === 'average')
    return good(entries.reduce((n, e) => n + e.amount, 0) / entries.length) ? goal.last_day : null;
  return good(entries.filter((e) => e.day === days.at(-1)).at(-1)!.amount) ? goal.last_day : null;
}

function plainPace(def: YearGoalDef, today: Day, parts: ReturnType<typeof plainParts> | null): string | null {
  const { goal } = def;
  const active =
    plainReached(def, today) === null && goal.abandoned_on === null && !(goal.last_day && today > goal.last_day);
  if (!parts || !active || today < goal.first_day || goal.kind === 'once' || goal.counts === 'any') return null;
  const entries = inTerm(def);
  const sum = entries.reduce((n, e) => n + e.amount, 0);
  if (goal.kind === 'average') {
    if (!entries.length) return null;
    const mean = sum / entries.length;
    return (goal.direction === 'down' ? mean <= goal.target! + EPS : mean >= goal.target! - EPS) ? 'well' : 'behind';
  }
  if (goal.kind === 'value') {
    if (!entries.length) return null;
    const day = entries.map((e) => e.day).sort().at(-1)!; // prettier-ignore
    const now = entries.filter((e) => e.day === day).at(-1)!.amount;
    const gone = Math.min(1, Math.max(0, (goal.start_value! - now) / (goal.start_value! - goal.target!)));
    const time = parts.judged(day) / parts.all;
    return gone >= time - EPS ? 'well' : 1 - gone >= 2 * (1 - time) - EPS ? 'far_behind' : 'behind';
  }
  const items = def.items.filter((i) => !i.deleted_at);
  const [have, target] =
    goal.kind === 'sum' ? [sum, goal.target!] : [items.filter((i) => i.done_on).length, goal.target ?? items.length];
  const time = parts.judged(today) / parts.all;
  const small = 10 ** (goal.decimals ?? 0);
  const asked = Math.floor(target * time * small + EPS) / small;
  if (time === 0 || have >= asked - EPS) return 'well';
  return 1 - have / target >= 2 * (1 - time) - EPS ? 'far_behind' : 'behind';
}

/** Days worth asking about: the ends of the term, a week after a part of it, and those of what was written. */
function daysToAsk(def: YearGoalDef, random: () => number): Day[] {
  const { first_day: first, last_day: last, abandoned_on: left } = def.goal;
  const some = (n: number) => Math.floor(random() * n);
  const known = [first, last, left, ...inTerm(def).map((e) => e.day)].filter((d): d is Day => d !== null);
  const near = known[some(known.length)]!;
  const month = `${first.slice(0, 4)}-${String(1 + some(12)).padStart(2, '0')}-${first.slice(8) > '28' ? '28' : first.slice(8)}`;
  return [
    step(near, some(3) - 1),
    step(first, 7 + some(3)),
    step(month, 6 + some(5)),
    step(first, some(400)),
    ...(last ? [last, step(last)] : []),
  ];
}

const SEEDS = [1, 2, 3, 4];
/** How many times each kind met each group and pace, in all the seeds. */
const seen: Record<string, number> = {};
test.each(SEEDS)('the group, the day and the pace agree with the plain way (seed %i)', (seed) => {
  const { next } = seeded(seed * 1000);
  const rows = goalRows();
  for (let i = 0; i < 1000; i++) {
    const def = randomYearGoal(next, rows);
    const { goal } = def;
    const parts = goal.last_day ? plainParts(goal.first_day, goal.last_day) : null;
    for (const today of daysToAsk(def, next)) {
      const standing = standingOf(def, today);
      const reached = plainReached(def, today);
      const group =
        reached !== null
          ? 'reached'
          : goal.abandoned_on
            ? 'abandoned'
            : goal.last_day && today > goal.last_day
              ? 'out_of_time'
              : 'active';
      const pace = plainPace(def, today, parts);
      const what = { today, group, reached, pace };
      const real = {
        today,
        group: standing.group as string,
        reached: standing.group === 'reached' ? standing.day : null,
        pace: (paceOf(def, today)?.pace ?? null) as string | null,
      };
      expect(real, JSON.stringify({ goal, entries: inTerm(def).map((e) => [e.day, e.amount]) })).toEqual(what);
      const key = `${goal.kind}${goal.counts ?? ''} ${group} ${pace}`;
      seen[key] = (seen[key] ?? 0) + 1;
    }
  }
});

test('every kind met every group, and every pace it can have: the comparison was of something', () => {
  for (const kind of ['sum', 'valueend', 'valueany', 'average', 'checklist', 'once'])
    for (const group of ['active', 'reached', 'abandoned', 'out_of_time'])
      expect(
        Object.keys(seen).some((k) => k.startsWith(`${kind} ${group}`)),
        `${kind} ${group}`,
      ).toBe(true);
  for (const kind of ['sum', 'valueend', 'checklist'])
    for (const pace of ['well', 'behind', 'far_behind'])
      expect(seen[`${kind} active ${pace}`], kind + pace).toBeGreaterThan(5);
});

test('the rows of two devices, in any order, say the same', () => {
  const { next } = seeded(77);
  const shuffled = <T>(list: readonly T[]) => [...list].map((x) => [next(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x); // prettier-ignore
  const rows = goalRows();
  for (let i = 0; i < 1500; i++) {
    const def = randomYearGoal(next, rows);
    const mixed = { ...def, entries: shuffled(def.entries), items: shuffled(def.items) };
    const today = step(def.goal.first_day, Math.floor(next() * 500));
    expect([standingOf(mixed, today), paceOf(mixed, today)]).toEqual([standingOf(def, today), paceOf(def, today)]);
  }
});

test('reminders fall inside the term, in order, and a goal waits for the latest one not seen yet', () => {
  const { next } = seeded(99);
  const rows = goalRows();
  let waits = 0;
  for (let i = 0; i < 1500; i++) {
    const def = randomYearGoal(next, rows);
    const { goal } = def;
    const days = reminderDays(def);
    expect(days).toEqual([...new Set(days)].sort());
    for (const d of days) expect(d > goal.first_day && d < goal.last_day!, d).toBe(true);
    const today = step(goal.first_day, Math.floor(next() * 500));
    const { group } = standingOf(def, today);
    const waiting = waitingFor(def, today);
    if (group === 'active') {
      const due = days.filter((d) => d <= today && d > goal.checked_on);
      expect(waiting?.day ?? null).toBe(due.at(-1) ?? null);
    }
    if (waiting) {
      waits++;
      // Opening it is enough: once its day is today's, it waits no more.
      expect(waitingFor({ ...def, goal: { ...goal, checked_on: today } }, today)).toBeNull();
    }
  }
  expect(waits).toBeGreaterThan(100);
});
