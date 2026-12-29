// The goal ring over every goal the creator can make (testing/goals.ts), on every kind of day, for what must hold for
// all of them; then over random goals and days, where a finished period's ring is its judgement and each part of a daily
// ring is its day's. The days, the patterns and the skips rotate through the thousands of goals, so each goal meets
// some and each of them meets every kind of goal. The design's own examples are in ring.test.ts.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { seeded } from '../demo/random';
import type { Day } from '../model/types';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { everyGoal, ringAt, startingOn, type GoalCase } from '../testing/goals';
import { picked, TestMetric, typed } from '../testing/metric';
import { addDays, daysFrom, eachDay, periodOf } from './calendar';
import { goalOn, levelsOn, versionOn, type MetricDef } from './defs';
import { goalKind, judgedOver, judgeGoal, meets, type Judged } from './goals';
import { readDays, type DayLog, type LoggedValue } from './reading';
import { isLimit, ringOf, type Ring } from './ring';
import { judgeSlips } from './slips';

// Thousands of goals on every kind of day: seconds alone, and past a minute when every core is busy with another file.
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

type Log = ReadonlyMap<Day, DayLog>;

const FIRST = '2025-12-29'; // a Monday, so the weeks, months and the year of 2026 are whole
const MON = '2026-10-12';
let cases: GoalCase[] = [];
beforeAll(() => {
  fakeToday(FIRST);
  seedStore();
  cases = everyGoal(FIRST);
});
beforeEach(() => fakeToday(FIRST));

/** What a day can be: its amounts, ratings, levels or the two answers, from the lowest to the highest. */
function valuesOf(def: MetricDef, day: Day): { n: number; entry: LoggedValue }[] {
  const v = versionOn(def, day)!;
  if (v.type === 'level') {
    return levelsOn(def, day)
      .sort((a, b) => a.score - b.score)
      .map((l) => ({ n: l.score, entry: picked(v, l) }));
  }
  const goal = goalOn(def, day)!;
  const target = goal.target ?? 1;
  const [low, high] = [v.min ?? 0, v.max ?? Math.max(1_000_000, target * 400)];
  const all = v.type === 'bool' ? [0, 1] : [low, target - 1, target, target + 1, goal.target_high ?? target, high];
  return [...new Set(all)]
    .filter((n) => n >= low && n <= high)
    .sort((a, b) => a - b)
    .map((n) => ({ n, entry: typed(v, n) }));
}

/** The best a day can do for the goal of a metric that never changes, and the worst. */
interface Ends {
  best: { n: number; entry: LoggedValue };
  worst: { n: number; entry: LoggedValue };
}
function endsOf(def: MetricDef): Ends {
  const g = goalOn(def, FIRST) ?? def.goals[0]!;
  const all = valuesOf(def, g.valid_from);
  const [low, high] = [all[0]!, all.at(-1)!];
  if (g.direction === 'none') return { best: low, worst: high };
  if (g.measure !== 'day') return g.direction === 'at_most' ? { best: low, worst: high } : { best: high, worst: low };
  const yes = all.find((x) => meets(g, x.n)) ?? high;
  const no = (g.direction === 'at_most' ? [...all].reverse() : all).find((x) => !meets(g, x.n)) ?? low;
  return isLimit(g) && g.days_count !== null ? { best: no, worst: yes } : { best: yes, worst: no };
}

/** What was logged on each day before and in the period tested, five ways. */
const PATTERNS: Record<string, (i: number) => 'best' | 'worst' | null> = {
  nothing: () => null,
  'only good days': () => 'best',
  'half the days': (i) => (i % 2 ? 'best' : null),
  'one good, one bad': (i) => (i % 2 ? 'worst' : 'best'),
  'only bad days': () => 'worst',
};

/**
 * The days worth looking at, a few at a time, which rotate through the goals and the patterns: every other day of a
 * week; three of a month, at its ends and its middle; one of a year, whose 365 days take long to read.
 */
function daysToTry(start: Day, end: Day, turn: number): Day[] {
  const n = daysFrom(start, end) + 1;
  if (n <= 7) return eachDay(start, end).filter((_, i) => i % 2 === turn % 2);
  const all = [0, 1, Math.floor(n / 2) - 1, Math.floor(n / 2), n - 3, n - 2, n - 1];
  return (n > 31 ? [0] : [0, 1, 2]).map((i) => addDays(start, all[(turn + i * 3) % all.length]!));
}

/**
 * True when some way of filling in the days still open meets the goal: the best answer on each, or all of them skipped.
 * What is logged today stands, but an amount can still grow, and one that can go below 0 can still fall.
 */
function canStillBeMet(def: MetricDef, { best }: Ends, log: Log, start: Day, end: Day, today: Day): boolean {
  const readings = new Map(readDays(def, start, today, log, today).map((r) => [r.day, r]));
  const v = versionOn(def, today)!;
  const after = addDays(end, 1);
  return [true, false].some((fill) => {
    const next = new Map(log);
    for (const day of eachDay(start, end)) {
      const r = readings.get(day);
      const answered = r?.kind === 'logged' || r?.kind === 'skipped';
      if (day > today || r?.kind === 'unanswered' || (day === today && !answered)) {
        next.set(day, fill ? { value: best.entry } : { skipped: true });
      } else if (day === today && r?.kind === 'logged' && v.type === 'number') {
        if (fill && (best.n >= r.value! || (v.min ?? 0) < 0)) next.set(day, { value: best.entry });
      }
    }
    const judged = judgeGoal(def, readDays(def, start, end, next, after), after);
    return judged.some((j) => j.start === start && j.verdict === 'met');
  });
}

const isPeriod = (def: MetricDef, day: Day) => {
  const g = goalOn(def, day)!;
  return g.direction !== 'none' && g.every_days === null && judgedOver(g) !== 'day';
};

/** What holds for every ring there is; the words say which goal and which day broke it. */
function checkRing(ring: Ring, where: string) {
  const numbers = [ring.fill, ring.value, ring.target, ring.left, ring.over, ring.needle, ring.ideal?.fill, ring.late];
  for (const n of [...numbers, ...ring.parts.map((p) => p.fill)]) {
    if (n !== null && n !== undefined && !Number.isFinite(n)) throw new Error(`${where}: a number isn't one`);
  }
  for (const share of [ring.fill, ring.ideal?.fill ?? 0, ring.needle ?? 0, ...ring.parts.map((p) => p.fill)]) {
    if (share < 0 || share > 1) throw new Error(`${where}: ${share} isn't a share`);
  }
  if ((ring.state === null) !== (ring.why !== null)) throw new Error(`${where}: ${ring.state} because ${ring.why}`);
  const met = ring.state === 'met' || ring.state === 'ideal';
  if (ring.parts.length) {
    if (ring.closed !== ring.parts.every((p) => p.state === 'met' || p.state === 'ideal'))
      throw new Error(`${where}: closed without every part`);
    if (ring.ideal && ring.ideal.closed !== ring.parts.every((p) => p.state === 'ideal'))
      throw new Error(`${where}: the second ring closed without every part at the ideal`);
  } else if (ring.shape !== 'parts' && ring.shape !== 'needle') {
    if (ring.closed !== met) throw new Error(`${where}: closed ${ring.closed} with ${ring.state}`);
    if (ring.closed && ring.fill !== 1) throw new Error(`${where}: closed and not full`);
    if (ring.ideal && ring.ideal.closed !== (ring.state === 'ideal'))
      throw new Error(`${where}: the second ring closed with ${ring.state}`);
  }
}

describe('every goal the creator can make', () => {
  test('there is one of each kind, period and rule for which days, on each answer', () => {
    const kinds = new Set(cases.map((c) => `${c.answer} ${c.kind}`));
    expect(kinds.size).toBe(3 + 7 + 5 + 3);
    const seen = new Set(cases.map((c) => goalKind(goalOn(c.def, FIRST)!)));
    expect(seen).toEqual(new Set(['reach', 'under', 'between', 'total', 'average', 'days', 'none']));
    for (const period of ['week', 'month', 'year']) {
      expect(cases.some((c) => goalOn(c.def, FIRST)!.period === period)).toBe(true);
    }
    expect(cases.length).toBeGreaterThan(500);
  });

  // The week from 12 October 2026, that October, or the whole of 2026: whole periods of a metric that began before.
  test.each(Object.keys(PATTERNS))('while its period runs, with %s logged', (pattern) => {
    cases.forEach((c, i) => {
      const goal = goalOn(c.def, FIRST)!;
      const ends = endsOf(c.def);
      const { start, end } = periodOf(MON, isPeriod(c.def, FIRST) ? goal.period : 'week');
      const from = addDays(start, -7) < FIRST ? FIRST : addDays(start, -7);
      daysToTry(start, end, i + Object.keys(PATTERNS).indexOf(pattern)).forEach((day, n) => {
        const log = new Map<Day, DayLog>();
        eachDay(from, day).forEach((d, k) => {
          const which = PATTERNS[pattern]!(k);
          if (which) log.set(d, { value: ends[which].entry });
        });
        const skip = [null, start, null, day][(i + n) % 4];
        if (skip) log.set(skip, { skipped: true });
        const where = `${c.name}, ${pattern}, on ${day}${skip ? ', skipped ' + skip : ''}`;
        const ring = ringAt(c.def, log, day, day, from);
        if (!ring) throw new Error(where + ': no ring');
        checkRing(ring, where);
        const slow = ring.state === 'behind' || ring.state === 'far';
        const kind = goalKind(goal);
        if (slow && day === start && !isLimit(goal) && kind !== 'between') {
          throw new Error(`${where}: ${ring.state} on the first day`);
        }
        if (kind === 'between' && ring.state === 'far') throw new Error(`${where}: far behind`);
        if (kind === 'none' && (slow || ring.state === 'missed')) throw new Error(`${where}: ${ring.state}`);
        if (!isPeriod(c.def, FIRST) || ring.closed) return;
        const possible = canStillBeMet(c.def, ends, log, start, end, day);
        if (possible === (ring.state === 'missed' || ring.why === 'empty')) {
          throw new Error(`${where}: ${ring.state}, and it ${possible ? 'can still' : 'can’t'} be met`);
        }
      });
    });
  });

  test('a first period and a paused one are never amber, red or grey, nor “going well”', () => {
    cases.forEach((c, i) => {
      if (!isPeriod(c.def, FIRST)) return;
      const ends = endsOf(c.def);
      const { start, end } = periodOf(MON, goalOn(c.def, FIRST)!.period);
      const began = addDays(start, 2);
      const pause = new TestMetric().pause(addDays(start, 1), addDays(start, 1));
      for (const [def, why, from] of [
        [startingOn(c.def, began), 'first', began],
        [{ ...c.def, pauses: [pause] }, 'broken', start],
      ] as const) {
        daysToTry(began, end, i).forEach((day, n) => {
          const which = (['best', 'worst', null] as const)[(i + n) % 3]!;
          const logged = which ? eachDay(began, day) : [];
          const log = new Map(logged.map((d): [Day, DayLog] => [d, { value: ends[which].entry }]));
          for (const today of [day, addDays(end, 1)]) {
            const where = `${c.name}, ${why}, ${which ?? 'nothing'} to ${day}, seen on ${today}`;
            const ring = ringAt(def, log, day, today, from)!;
            checkRing(ring, where);
            if (!ring.closed && (ring.state !== null || ring.why !== why)) {
              throw new Error(`${where}: ${ring.state}, ${ring.why}`);
            }
          }
        });
      }
    });
  });
});

// ------------------------------------------------------------ random goals and days

describe('random goals and days', () => {
  const RUNS = 1500;
  test('a finished period’s ring is its judgement, and each part of a daily ring its day’s', () => {
    const { next: random } = seeded(20261224);
    const pick = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)]!;
    let [periods, parts] = [0, 0];
    for (let run = 0; run < RUNS; run++) {
      const c = pick(cases);
      const began = addDays('2026-08-31', Math.floor(random() * 20));
      let def = startingOn(c.def, began);
      if (random() < 0.2) {
        const p = new TestMetric().pause(addDays(began, 15), addDays(began, 15 + Math.floor(random() * 9)));
        def = { ...def, pauses: [p] };
      }
      const today = addDays(began, 20 + Math.floor(random() * 60));
      const log = new Map<Day, DayLog>();
      const full = random();
      for (const day of eachDay(began, today)) {
        const x = random();
        if (x < full) log.set(day, { value: pick(valuesOf(def, day)).entry });
        else if (x > 0.95) log.set(day, { skipped: true });
      }
      const readings = readDays(def, began, today, log, today);
      const judged = judgeGoal(def, readings, today);
      const byStart = new Map(judged.map((j): [Day, Judged] => [j.start, j]));
      const { slips } = judgeSlips(def, readings, today);
      for (const day of [today, ...eachDay(began, today).filter(() => random() < 0.15)]) {
        const where = `run ${run}: ${c.name}, from ${began}, ${day} seen on ${today}`;
        const ring = ringOf(def, day, today, { readings, slips })!;
        checkRing(ring, where);
        if (isPeriod(def, day)) {
          const j = byStart.get(ring.start)!;
          expect([ring.end, ring.value ?? 0], where).toEqual([j.end, j.value ?? 0]);
          if (j.end >= today) continue;
          const state = { met: j.ideal ? 'ideal' : 'met', missed: 'missed', undecided: null, open: null, none: null };
          expect(ring.state, where).toBe(state[j.verdict]);
          periods++;
        }
        for (const p of ring.parts) {
          const j = byStart.get(p.day);
          if (p.day > today) expect(p.state, where).toBeNull();
          else if (j?.verdict === 'met') expect(p.state, where).toBe(j.ideal ? 'ideal' : 'met');
          else if (j?.verdict !== 'missed') expect(p.state, where).toBeNull();
          else if (p.day < today) expect(p.state, where).toBe('missed');
          parts++;
        }
      }
    }
    expect(periods).toBeGreaterThan(500);
    expect(parts).toBeGreaterThan(5000);
  });
});
