// The ring of a card in Stats: the Log's own while the range lies in one period of the goal, else what was reached
// against what was asked. Whatever the goal, it is closed exactly when the card says that the goal was met, and it has
// the colour of the sign beside it.
import { describe, expect, test } from 'vitest';
import { judgedOf, readingsOf, setDefinitions, setLog } from '../data';
import type { MetricDef } from '../metrics/defs';
import { ringOf } from '../metrics/ring';
import type { Day, MetricGoalRow, MetricRow, MetricVersionRow } from '../model/types';
import type { LoggedDay } from '../repository/types';
import { goalSummary, shownOf, type GoalSummary, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics, seedStore } from '../testing/fixtures';
import { everyGoal } from '../testing/goals';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { cardRing, type CardRing } from './cardRing';

const START = '2026-10-05'; // a Monday
const TODAY = '2026-12-16'; // a Wednesday
const DEC = ['2026-12-01', '2026-12-31'] as const;
const NOV = ['2026-11-01', '2026-11-30'] as const;

interface Drawn extends CardRing {
  goal: GoalSummary;
  s: Shown;
}

/** One metric with this goal and these values from START, over a range. */
function drawn(
  [version, goal, metric = {}]: [Partial<MetricVersionRow>, Partial<MetricGoalRow>, Partial<MetricRow>?],
  value: (day: Day, i: number) => number | null,
  [from, to]: readonly [Day, Day],
  today: Day = TODAY,
): Drawn {
  fakeToday(today);
  const m = new TestMetric({ name: 'Test', ...metric });
  const v = m.version(START, version);
  m.goal(START, goal);
  const log = listDays(START, today).flatMap((day, i): LoggedDay[] => {
    const n = value(day, i);
    return n === null ? [] : [loggedOn(day, [m, typed(v, n)])];
  });
  seedMetrics([m], log);
  const s = shownOf(m.def, to < today ? to : today)!;
  const summary = goalSummary(s, from, to < today ? to : today)!;
  return { ...cardRing(s, summary, to), goal: summary, s };
}

const WEEKLY = { measure: 'total', period: 'week', target: 5 } as const;
const HOURS = { unit: 'h', decimals: 1 };
const TOTAL = { summary: 'total' } as const;

describe('a range of several periods: what was reached of what was asked', () => {
  test('5 h a week over November: full once its total is there, and the part of it before', () => {
    const at = (h: number) => drawn([HOURS, WEEKLY, TOTAL], () => h, NOV).ring;
    expect(at(1)).toMatchObject({ shape: 'fill', state: 'met', fill: 1, closed: true, ideal: null });
    // 30 days at 0.5 h are 15 h of the 20 h asked.
    expect(at(0.5)).toMatchObject({ state: 'behind', closed: false, fill: 0.75 });
    expect(at(0)).toMatchObject({ closed: false, fill: 0 });
  });

  test('its second ring fills towards the ideal, and closes only there', () => {
    const at = (h: number) => drawn([HOURS, { ...WEEKLY, ideal: 10 }, TOTAL], () => h, NOV).ring;
    expect(at(1.2)).toMatchObject({ state: 'met', closed: true, ideal: { closed: false } });
    expect(at(1.2).ideal!.fill).toBeCloseTo(0.9); // 36 h of 40
    expect(at(2)).toMatchObject({ state: 'ideal', closed: true, ideal: { fill: 1, closed: true } });
  });

  test('a limit empties: what is left of it, then nothing', () => {
    const limit = { ...WEEKLY, direction: 'at_most', target: 7 } as const;
    const at = (n: number) => drawn([{ unit: 'cups' }, limit, TOTAL], (_, i) => (i % n ? 0 : 2), NOV);
    const kept = at(4);
    expect(kept.goal.status).toBe('ok');
    expect(kept.ring).toMatchObject({ shape: 'drain', state: 'met', closed: true });
    const over = at(1);
    expect(over.goal.status).toBe('far');
    expect(over.ring).toMatchObject({ shape: 'drain', state: 'far', fill: 0, closed: false });
  });

  test('a rating from −5 to 5 is read from its lowest value, never from 0', () => {
    const goal = { measure: 'average', period: 'week', target: 2 } as const;
    const at = (n: number) =>
      drawn([{ type: 'scale', min: -5, max: 5, step: 1 }, goal, { summary: 'average' }], () => n, NOV).ring;
    expect(at(-5)).toMatchObject({ fill: 0, closed: false });
    expect(at(0).fill).toBeCloseTo(5 / 7); // 5 of the 7 steps from −5 to 2
    expect(at(2)).toMatchObject({ fill: 1, closed: true });
  });
});

describe('a range inside one period of the goal: the ring of the Log', () => {
  test('this week, running: how it is going, in the Log’s words', () => {
    const week = ['2026-12-14', '2026-12-20'] as const;
    const { s, ring, running } = drawn([HOURS, WEEKLY, TOTAL], (d) => (d === '2026-12-14' ? 3 : 0), week);
    expect(ring).toEqual(ringOf(s.def, TODAY, TODAY, { readings: readingsOf(s.def) }));
    expect(running).toBe(ring);
    expect(ring).toMatchObject({ state: 'going', closed: false, fill: 0.6 });
  });

  test('a goal by month this month, before and after it is over', () => {
    const monthly = { measure: 'total', period: 'month', target: 20 } as const;
    const running = drawn([HOURS, monthly, TOTAL], () => 0.5, DEC);
    expect(running.running).toBe(running.ring);
    const over = drawn([HOURS, monthly, TOTAL], () => 0.5, NOV);
    expect(over.goal.status).toBe('low'); // over, it is judged by how near it got, as any month
    expect(over).toMatchObject({ running: null, ring: { state: 'behind', closed: false, fill: 0.75 } });
  });
});

// Every goal the creator can make, on a log that meets some of its days and not others.
describe('every goal', () => {
  const cases = everyGoal(START);
  const LOGS: [string, (i: number) => number | null][] = [
    ['nothing at all', () => null],
    ['every third day', (i) => (i % 3 ? null : 1)],
    ['every day, up and down', (i) => (i * 7) % 5],
  ];
  const RANGES: [string, Day, Day][] = [
    ['this week', '2026-12-14', TODAY],
    ['this month', '2026-12-01', TODAY],
    ['November', ...NOV],
    ['ten days', '2026-11-26', '2026-12-05'],
    ['all time', START, TODAY],
  ];
  const COLOURS = { ok: 'met', good: 'ideal', low: 'behind', far: 'far', missed: 'missed' } as const;

  /** This metric alone in the store, with these values where its version takes them. */
  function store(def: MetricDef, value: (i: number) => number | null) {
    const v = def.versions[0]!;
    const levels = def.levels;
    const log = listDays(START, TODAY).flatMap((day, i): LoggedDay[] => {
      const n = value(i);
      if (n === null) return [];
      const id = def.metric.id;
      const given =
        v.type === 'level'
          ? { version: v.id, value: null, level: levels[n % levels.length]!.id }
          : { version: v.id, value: v.type === 'bool' ? n % 2 : n, level: null };
      const taps = v.input === 'increment' ? { [id]: [{ version: v.id, amount: n || 1, at: '' }] } : {};
      return [{ day, values: v.input === 'increment' ? {} : { [id]: given }, taps } as unknown as LoggedDay];
    });
    setDefinitions({
      categories: [],
      tags: [],
      metrics: [def],
      deleted: [],
      deletedCategories: [],
      lists: [],
      settings: {},
    });
    setLog(log);
  }

  test.each(LOGS)('closed exactly when met, and the colour of its sign: %s', (_, value) => {
    fakeToday(TODAY);
    seedStore();
    const wrong: string[] = [];
    // A few hundred goals of the thousands, spread over all of them.
    const step = Math.ceil(cases.length / 400);
    let closed = 0;
    for (let i = 0; i < cases.length; i += step) {
      const { name, def } = cases[i]!;
      store(def, value);
      for (const [range, from, to] of RANGES) {
        const s = shownOf(def, to)!;
        const goal = goalSummary(s, from, to);
        if (!goal) continue;
        const { ring, running } = cardRing(s, goal, to);
        const say = (what: string) => wrong.push(`${name}, ${range}: ${what}`);
        const met = goal.status === 'ok' || goal.status === 'good';
        if (ring.closed) closed++;
        if (!(ring.fill >= 0 && ring.fill <= 1)) say('fill ' + ring.fill);
        if (ring.ideal && !(ring.ideal.fill >= 0 && ring.ideal.fill <= 1)) say('ideal ' + ring.ideal.fill);
        if (running) continue; // it says how it is going, not a result
        if (ring.closed !== met) say(`closed ${ring.closed}, but ${goal.status} "${goal.text}"`);
        const colour = COLOURS[goal.status as keyof typeof COLOURS] ?? null;
        if (ring.state !== colour) say(`${ring.state} beside ${goal.status} "${goal.text}"`);
      }
    }
    expect(wrong.slice(0, 12)).toEqual([]);
    expect(closed).toBeGreaterThan(0);
  });

  test('"none at all" keeps its own ring in Stats, and says what the Log says', () => {
    const none = drawn(
      [{ type: 'bool', required: 1 }, { direction: 'none' }, { better: 'lower' }],
      (d) => (d === '2026-12-04' ? 1 : 0),
      ['2026-12-14', TODAY],
    );
    const slips = judgedOf(none.s.def).slips!.slips;
    expect(slips).toEqual(['2026-12-04']);
    expect(addDays(slips[0]!, 12)).toBe(TODAY);
    expect(none.ring.closed).toBe(none.goal.status === 'ok');
  });
});
