// By weekday, with no DOM: what counts as "it" for each kind of metric and of goal, one rule for its seven days; how
// sure a weekday is, and that chance alone is almost never called a clear habit; the bars, the lists and the grid.
import { beforeEach, describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { LoggedValue } from '../metrics/reading';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { fakeToday } from '../testing/clock';
import { seedMetrics, seedStore } from '../testing/fixtures';
import { everyGoal } from '../testing/goals';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { statsLog } from './fixtures';
import {
  anyDay,
  barsOf,
  brightest,
  farOf,
  firstRow,
  footText,
  gridCells,
  habitOf,
  habitText,
  habitsOf,
  onDay,
  sentence,
  sureText,
  tailOf,
  WEEKDAY,
  weekdays,
  type Group,
  type WeekdayRow,
} from './weekdays';

const TODAY = '2026-12-20'; // a Sunday
const START = '2026-09-07'; // a Monday, 15 whole weeks before
beforeEach(() => fakeToday(TODAY));

interface Given {
  goal?: Partial<MetricGoalRow> | null;
  metric?: ConstructorParameters<typeof TestMetric>[0];
  version?: Partial<MetricVersionRow>;
  change?: (m: TestMetric) => void;
}

/** One metric in the store, with the value `value` gives each day by its weekday (0 = Monday) and its week. */
function given(value: (weekday: number, week: number, day: Day) => number | null, o: Given = {}): WeekdayRow {
  const m = new TestMetric({ name: 'Study', ...(o.version?.type === 'bool' ? {} : { summary: 'total' }), ...o.metric });
  const v = m.version(START, { type: 'number', unit: 'h', ...o.version });
  if (o.goal) m.goal(START, o.goal);
  o.change?.(m);
  const log = listDays(START, TODAY).flatMap((d, i) => {
    const n = value(i % 7, Math.floor(i / 7), d);
    return n === null ? [] : [loggedOn(d, [m, typed(v, n)])];
  });
  seedMetrics([m], log);
  return weekdays(START, TODAY).rows[0]!;
}
const chances = (r: WeekdayRow) => barsOf(r, 'chance').map((b) => b.text);
const bool = { version: { type: 'bool', unit: null } } as const;
/** The same, asked for every day: one left blank is not a no. */
const asked = { version: { ...bool.version, required: 1 } } as const;
const average = { metric: { summary: 'average' } } as const;

describe('what “it” is: one rule for the seven days, and the sentence says it', () => {
  test('a yes or no: done', () => {
    const r = given((w, k) => (w === 1 || (w === 4 && k < 3) ? 1 : 0), bool);
    expect(r.counts).toBe('yes');
    expect(chances(r)).toEqual(['0%', '100%', '0%', '0%', '20%', '0%', '0%']);
    expect(sentence(r, 'chance')).toBe('You said yes to Study on 100% of Tuesdays, and on 0% of Mondays.');
    expect(sentence(r, 'average')).toBe(sentence(r, 'chance'));
  });

  test('with words of the maker’s, theirs', () => {
    const r = given((w) => (w === 5 ? 1 : 0), { version: { ...bool.version, yes_label: 'I had one' } });
    expect(sentence(r, 'chance')).toBe('You answered “I had one” to Study on 100% of Saturdays, and on 0% of Mondays.');
  });

  test('a goal for each day: reached, by the one in force today, in every day of the range', () => {
    const m = given((w) => (w === 6 ? 3 : 2), {
      goal: { direction: 'at_least', target: 5 },
      // Until December it asked for 5: then no day reached it, and the bars are about the 2.5 of today.
      change: (x) => x.goal('2026-12-01', { direction: 'at_least', target: 2.5 }),
    });
    expect(m.counts).toBe('goal');
    expect(chances(m)).toEqual(['0%', '0%', '0%', '0%', '0%', '0%', '100%']);
    expect(sentence(m, 'chance')).toBe('Study was 2.5 h or more on 100% of Sundays, and on 0% of Mondays.');
  });

  test('a limit for each day: kept', () => {
    const r = given((w) => (w > 4 ? 3 : 1), { goal: { direction: 'at_most', target: 2 } });
    expect(sentence(r, 'chance')).toBe('Study was at most 2 h on 100% of Mondays, and on 0% of Saturdays.');
  });

  test('“none at all”: a day without it, in chance; its average is what was logged', () => {
    const r = given((w) => (w === 5 ? 2 : 0), { goal: { direction: 'none', target: null } });
    expect(r.counts).toBe('without');
    expect(sentence(r, 'chance')).toBe('You went without Study on 100% of Mondays, and on 0% of Saturdays.');
    expect(sentence(r, 'average')).toBe('Study is highest on Saturdays, 2 h on average, and lowest on Mondays, 0 h.');
    const yes = given((w) => (w === 5 ? 1 : 0), { ...bool, goal: { direction: 'none', target: null } });
    expect(sentence(yes, 'chance')).toBe('You went without Study on 100% of Mondays, and on 0% of Saturdays.');
    expect(sentence(yes, 'average')).toBe('You said yes to Study on 100% of Saturdays, and on 0% of Mondays.');
  });

  test('a goal that is not for each day doesn’t say what a day must be', () => {
    const weekly = { direction: 'at_least', measure: 'total', period: 'week', target: 5 } as const;
    expect(given((w) => (w < 3 ? 2 : 0), { goal: weekly }).counts).toBe('some');
    const everyTen = { direction: 'at_least', target: 1, every_days: 10 } as const;
    expect(given((w) => (w < 3 ? 2 : 0), { goal: everyTen }).counts).toBe('some');
  });

  test('an average: above the usual one', () => {
    const r = given((w) => (w === 6 ? 9 : 7), average);
    expect(r).toMatchObject({ counts: 'average', against: '7.29 h' });
    expect(sentence(r, 'chance')).toBe(
      'Study was above your average, 7.29 h, on 100% of Sundays, and on 0% of Mondays.',
    );
    expect(sentence(r, 'average')).toBe('Study is highest on Sundays, 9 h on average, and lowest on Mondays, 7 h.');
  });

  test('a total: done, or above the usual amount, whichever splits the days closer to half', () => {
    const some = given((w) => (w < 4 ? 1 + w : 0));
    expect(some.counts).toBe('some');
    expect(sentence(some, 'chance')).toBe('There was some Study on 100% of Mondays, and on 0% of Fridays.');
    // Every day: "some" would say 100% seven times.
    const daily = given((w) => (w < 3 ? 4 : 1));
    expect(daily.counts).toBe('average');
    expect(sentence(daily, 'chance')).toBe(
      'Study was above your average, 2.29 h a day, on 100% of Mondays, and on 0% of Thursdays.',
    );
  });

  test('levels: above the first one', () => {
    seedStore(statsLog());
    const r = weekdays('2026-11-02', '2026-12-07').rows.find((x) => x.s.summary === 'level')!;
    expect(r.counts).toBe('level');
    expect(sentence(r, 'chance')).toMatch(/^.+ was above “.+” on \d+% of \w+days(, and on \d+% of \w+days)?\.$/);
  });

  test('every day the same: no weekday is named', () => {
    expect(
      sentence(
        given(() => 1, bool),
        'chance',
      ),
    ).toBe('You said yes to Study on 100% of days, whatever the weekday.');
    expect(
      sentence(
        given(() => 7, average),
        'average',
      ),
    ).toBe('Study is 7 h on average, whatever the weekday.');
  });

  test('asked on one weekday alone, only that one is told', () => {
    const r = given((w, k) => (w === 2 ? k % 2 : null), asked);
    expect(sentence(r, 'chance')).toBe('You said yes to Study on 47% of Wednesdays.');
    expect(barsOf(r, 'chance')[0]).toMatchObject({ v: null, text: '', says: 'Mondays: fewer than 2 days logged' });
  });
});

/** Seven weekdays of `weeks` each, with `at(i)` the chance of each one. */
function tossed(weeks: number, next: () => number, at: (i: number) => number): { days: Group[]; any: Group } {
  const group = (n: number, hits: number): Group => ({ n, hits, chance: hits / n, average: hits / n });
  const days = Array.from({ length: 7 }, (_, i) =>
    group(
      weeks,
      Array.from({ length: weeks }, () => (next() < at(i) ? 1 : 0)).reduce<number>((a, b) => a + b, 0),
    ),
  );
  return {
    days,
    any: group(
      weeks * 7,
      days.reduce((a, d) => a + d.hits, 0),
    ),
  };
}

describe('how sure it is', () => {
  test('“a clear habit” from 3.5 standard errors, “probably a habit” from 2.6', () => {
    const all = { n: 700, hits: 350 }; // half of them: with 100 of a weekday an error is 5 points
    expect(farOf(68, 100, all)).toMatchObject({ far: expect.closeTo(3.6, 5), sure: 'clear' });
    expect(farOf(67, 100, all)).toMatchObject({ far: expect.closeTo(3.4, 5), sure: 'probable' });
    expect(farOf(37, 100, all).sure).toBe('probable');
    expect(farOf(62, 100, all)).toMatchObject({ far: expect.closeTo(2.4, 5), sure: 'alike' });
  });

  test('the chance worked out exactly: something rare is no habit for a day or two', () => {
    // 3 of 22 Tuesdays, of the 5 days in 154 it ever happened: 2.7 standard errors away, and not strange at all.
    expect(farOf(3, 22, { n: 154, hits: 5 }).far).toBeGreaterThan(WEEKDAY.probable);
    expect(farOf(3, 22, { n: 154, hits: 5 }).sure).toBe('alike');
    expect(tailOf(1, 1, { n: 2, hits: 1 })).toBeCloseTo(0.5, 10);
    expect(tailOf(0, 5, { n: 10, hits: 5 })).toBeCloseTo(1 / 252, 10);
    expect(tailOf(5, 5, { n: 10, hits: 5 })).toBeCloseTo(1 / 252, 10);
    expect(farOf(9, 9, { n: 63, hits: 63 })).toEqual({ far: 0, sure: 'alike' });
  });

  test.each([22, 52, 260])(
    '23 metrics of random days, %i of each weekday: a false “clear habit” in at most one run in ten',
    (weeks) => {
      const random = seeded(20261225 + weeks);
      const RUNS = weeks > 100 ? 100 : 500;
      let wrong = 0;
      for (let run = 0; run < RUNS; run++) {
        // From something done almost never to almost every day.
        const found = Array.from({ length: 23 }, (_, m) => {
          const p = 0.02 + (0.96 * m) / 22;
          const { days, any } = tossed(weeks, random.next, () => p);
          return habitOf(days, any)?.sure === 'clear';
        });
        if (found.some(Boolean)) wrong++;
      }
      expect(wrong / RUNS).toBeLessThanOrEqual(0.1);
    },
  );

  test('and a real one is found', () => {
    const random = seeded(7);
    const found = Array.from({ length: 200 }, () => {
      const { days, any } = tossed(26, random.next, (i) => (i === 1 ? 0.83 : 0.35));
      const h = habitOf(days, any)!;
      return h.i === 1 && h.more && h.sure === 'clear';
    });
    expect(found.filter(Boolean).length).toBeGreaterThan(150);
  });

  test('in words, with its days; fewer than 6 of a weekday are too few to trust', () => {
    const clear = given((w, k) => (w === 1 ? 1 : k % 5 === w % 5 ? 1 : 0), bool);
    expect(sureText(clear, 'chance')).toBe('A clear habit: more often on Tuesdays. 15 Tuesdays logged.');
    const less = given((w, k) => (w === 4 ? 0 : k % 5 === w % 5 ? 0 : 1), bool);
    expect(sureText(less, 'chance')).toBe('A clear habit: less often on Fridays. 15 Fridays logged.');
    expect(
      sureText(
        given((_, k) => k % 2, bool),
        'chance',
      ),
    ).toBe('The days are quite alike. 105 days logged.');
    const few = given((w, k) => (k < 5 ? Number(w === 1) : null), asked);
    expect(few.habit).toBeNull();
    expect(sureText(few, 'chance')).toBe('Too few to trust yet: 5 of a weekday at most, and it takes 6.');
  });
});

describe('the bars', () => {
  test('a chance goes from 0 to 100%, with the dotted line at any day', () => {
    const r = given((w) => (w < 2 ? 1 : 0), bool);
    expect(barsOf(r, 'chance')[0]).toEqual({
      i: 0,
      v: 1,
      text: '100%',
      says: 'Mondays: 15 of 15 days, 100%',
      value: '100%',
      line: '15 of 15 days',
      from: 0,
      to: 1,
    });
    expect(anyDay(r, 'chance')).toEqual({ at: 2 / 7, text: '29%' });
  });

  test('a total starts at zero, and what is below zero hangs from it', () => {
    const up = barsOf(
      given((w) => w),
      'average',
    );
    expect(up.map((b) => [b.from, b.to])).toEqual([0, 1, 2, 3, 4, 5, 6].map((n) => [0, n / 6]));
    const r = given((w) => (w === 0 ? -5 : 15), { version: { min: -20 } });
    const [monday, tuesday] = barsOf(r, 'average');
    expect(monday).toMatchObject({ from: 0, to: 0.25, says: 'Mondays: -5 h on average over 15 days' });
    expect(tuesday).toMatchObject({ from: 0.25, to: 1 });
    expect(footText(r, 'average')).toBeNull();
  });

  test('an average starts a fifth under its lowest weekday, and says so', () => {
    const r = given((w) => (w === 6 ? 8 : 5), average);
    expect(barsOf(r, 'average').map((b) => b.to)).toEqual([0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 1]);
    expect(footText(r, 'average')).toBe('4 h');
    expect(footText(r, 'chance')).toBeNull();
  });

  test('a number fits over its bar', () => {
    const texts = (n: number, version: Partial<MetricVersionRow> = {}) =>
      barsOf(
        given(() => n, { ...average, version }),
        'average',
      )[0]!.text;
    expect([texts(7.25), texts(812.4), texts(8012.4), texts(1234567)]).toEqual(['7.25', '812.4', '8,012', '1.23m']);
    expect(texts(7.75, { time_format: 'hm' })).toBe('7:45');
  });

  test('the strong one is the habit’s day, or the highest', () => {
    const less = given((w, k) => (w === 4 ? 0 : k % 5 === w % 5 ? 0 : 1), bool);
    expect(brightest(less, 'chance')).toBe(4);
    expect(
      brightest(
        given((w, k) => (w === 3 ? 1 : k % 2), bool),
        'average',
      ),
    ).toBe(3);
  });
});

describe('the lists beside them', () => {
  /** Twelve metrics: `sure` of them with a weekday of their own, the rest the same every day. */
  function many(sure: number): WeekdayRow[] {
    const all = Array.from({ length: 12 }, (_, i) => {
      const m = new TestMetric({ name: 'M' + i });
      return { m, v: m.version(START, { type: 'bool' }) };
    });
    seedMetrics(
      all.map((x) => x.m),
      listDays(START, TODAY).map((d, k) =>
        loggedOn(
          d,
          ...all.map(({ m, v }, i): [TestMetric, LoggedValue] => [
            m,
            typed(v, i < sure ? Number(k % 7 === i % 7) : k % 2),
          ]),
        ),
      ),
    );
    return weekdays(START, TODAY).rows;
  }

  test('at most five habits, only the ones worth telling, and none when there is none', () => {
    expect(habitsOf(many(7)).map((r) => r.habit.sure)).toEqual(Array(WEEKDAY.listed).fill('clear'));
    expect(habitsOf(many(2)).map((r) => [r.s.name, r.habit.i])).toEqual([
      ['M0', 0],
      ['M1', 1],
    ]);
    expect(habitsOf(many(0))).toEqual([]);
  });

  test('it opens on the metric with the clearest habit', () => {
    expect(firstRow(many(0))?.s.name).toBe('M0');
    const rows = many(3).slice(2);
    expect(firstRow([...rows].reverse())?.s.name).toBe('M2');
  });

  test('one weekday: what changes most on it first, in points, and “as on any day” under 3', () => {
    const day = onDay(many(2), 0);
    expect(day).toHaveLength(WEEKDAY.listed);
    expect(day[0]).toMatchObject({ v: '100%', points: 86, say: '86 points more than usual' });
    expect(day[1]).toMatchObject({ v: '0%', points: -14, say: '14 points less than usual' });
    const alike = given((w, k) => (w === 0 ? Number(k % 5 < 2) : k % 2), bool);
    expect(alike.days[0]!.chance).toBeCloseTo(0.4);
    expect(onDay([alike], 1)[0]).toMatchObject({ v: '47%', say: 'As on any day' });
    const few = given((w, k) => (k < 3 ? Number(w === 1) : null), asked);
    expect(onDay([few], 1)[0]).toMatchObject({ v: '100%', points: null, say: 'Only 3 Tuesdays logged' });
  });
});

test('the lists say what each chance is of, and so does how sure it is over the averages', () => {
  const said = (r: WeekdayRow) => habitText(r, r.habit!);
  const yes = given((w) => Number(w === 1), bool);
  expect(said(yes)).toBe('More often on Tuesdays');
  const limit = given((w) => (w === 5 ? 3 : 1), { goal: { direction: 'at_most', target: 2 } });
  expect(said(limit)).toBe('at most 2 h: less often on Saturdays');
  expect(onDay([limit], 5)[0]!.say).toBe('at most 2 h: 86 points less than usual');
  const none = given((w) => Number(w === 5), { ...bool, goal: { direction: 'none', target: null } });
  expect(said(none)).toBe('without it: less often on Saturdays');
  const usual = given((w) => (w === 6 ? 9 : 7), average);
  expect(said(usual)).toBe('above average: more often on Sundays');
  expect(sureText(usual, 'average')).toBe('A clear habit: above average, more often on Sundays. 15 Sundays logged.');
  const maybe = given((w, k) => (w === 1 ? Number(k < 13) : Number(k % 2)), bool);
  expect(maybe.habit?.sure).toBe('probable');
  expect(said(maybe)).toBe('More often on Tuesdays, probably');
});

test('the grid says what the bars say, darker for a metric’s higher weekday', () => {
  const r = given((w) => (w === 6 ? 8 : 7), average);
  expect(gridCells(r, 'average')[6]).toEqual({
    text: '8 h',
    title: 'Study · Sundays: 8 h on average over 15 days',
    shade: 1,
    none: false,
  });
  expect(gridCells(r, 'average')[0]!.shade).toBe(0);
  expect(gridCells(r, 'chance').map((c) => c.text)).toEqual(chances(r));
});

test('on random days of every kind of goal the creator can make: one rule, days that add up, and a sentence', () => {
  const random = seeded(263);
  const cases = everyGoal(START);
  const seen = new Set<string>();
  for (let k = 0; k < cases.length; k += 7) {
    const { def, name, answer } = cases[k]!;
    const version = def.versions[0]!;
    const [low, high] = [version.min ?? 0, version.max ?? 10];
    const value = (): LoggedValue => {
      const at = random.next();
      const level_id = answer === 'level' ? def.levels[Math.floor(at * def.levels.length)]!.id : null;
      const n = answer === 'bool' ? Math.round(at) : Math.round(low + at * (high - low));
      return { value: level_id ? null : n, level_id, version_id: version.id };
    };
    const log = listDays(START, TODAY)
      .filter(() => random.next() < 0.7)
      .map((day) => {
        const v = value();
        return version.increment === null
          ? { day, values: { [def.metric.id]: v }, taps: {} }
          : { day, values: {}, taps: { [def.metric.id]: [{ amount: v.value!, version_id: version.id }] } };
      });
    seedMetrics([{ def } as TestMetric], log);
    const r = weekdays(START, TODAY).rows[0]!;
    seen.add(r.counts);
    const sum = (of: (g: Group) => number) => r.days.reduce((a, d) => a + of(d), 0);
    expect([name, sum((g) => g.n), sum((g) => g.hits)]).toEqual([name, r.any.n, r.any.hits]);
    for (const show of ['chance', 'average'] as const) {
      const said = sentence(r, show);
      expect([name, said]).toEqual([name, expect.stringMatching(/day|weekday/)]);
      expect(said).not.toMatch(/NaN|undefined|Infinity|\{\{/);
      for (const b of barsOf(r, show)) {
        expect(b.from).toBeGreaterThanOrEqual(0);
        expect(b.to).toBeGreaterThanOrEqual(b.from);
        expect(b.to).toBeLessThanOrEqual(1);
      }
    }
  }
  expect([...seen].sort()).toEqual(['average', 'goal', 'level', 'some', 'without', 'yes']);
});
