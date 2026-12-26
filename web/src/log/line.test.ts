// The line under a metric's name on the Log: for every kind of goal, its numbers and the state's word; what is said
// besides only where there is room; the open day's unsaved answer counted; and without a goal, the last days and what
// they come to. Never a word about a day not answered.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { putLogDay } from '../data';
import { setLanguage } from '../i18n';
import type { DayLog, LoggedValue } from '../metrics/reading';
import type { Better, Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { fakeToday } from '../testing/clock';
import { defOf, logged, seedStore } from '../testing/fixtures';
import { everyGoal } from '../testing/goals';
import { everyDay, logOf, TestMetric, typed } from '../testing/metric';
import { eachDay } from '../metrics/calendar';
import { keptLine, lineText, logSource, rowLine } from './line';

const START = '2026-08-01'; // long before, so every period here is whole
// The week of Monday 12 to Sunday 18 October 2026.
const [MON, TUE, WED, THU, , SAT, SUN] = eachDay('2026-10-12', '2026-10-18') as [Day, Day, Day, Day, Day, Day, Day];

beforeEach(() => {
  fakeToday(THU);
  seedStore();
});
afterEach(() => setLanguage('en'));

interface Case {
  v?: Partial<MetricVersionRow>;
  g?: Partial<MetricGoalRow> | null;
  metric?: ConstructorParameters<typeof TestMetric>[0];
  from?: Day;
  levels?: string[];
}
/** A metric that began long ago, and its line on a day from what was logged by then. */
function made({ v = {}, g = null, metric, from = START, levels = [] }: Case) {
  const m = new TestMetric(metric);
  const version = m.version(from, { when_blank: 'blank', ...v });
  if (g) m.goal(from, g);
  const named = levels.map((l) => m.level(l));
  const line = (log: Record<Day, number | DayLog>, day: Day = THU, now: Day = day, draft?: number | null) => {
    const entries: Record<Day, LoggedValue | DayLog> = {};
    for (const [d, x] of Object.entries(log)) entries[d] = typeof x === 'number' ? typed(version, x) : x;
    const answer = typeof draft === 'number' ? { value: draft } : draft;
    return rowLine(m.def, day, answer, logSource(logOf(entries), now));
  };
  /** As a narrow row shows it, and what a wide one adds. */
  const says = (...args: Parameters<typeof line>) => {
    const l = line(...args);
    return (
      l.text.map((p) => p.text).join('') + (l.word ? `, ${l.word}` : '') + l.besides.map((b) => ` · ${b}`).join('')
    );
  };
  return { m, version, line, says, named };
}

describe('with a goal', () => {
  test('a total a week: how much of it is there, then its ideal once it is met', () => {
    const { says, line } = made({
      v: { unit: 'h', decimals: 1 },
      g: { measure: 'total', period: 'week', target: 5, ideal: 8 },
    });
    expect(says({ [MON]: 1 }, THU)).toBe('1 of 5 h, far behind');
    expect(says({ [MON]: 3 }, THU)).toBe('3 of 5 h, going well');
    expect(says({ [MON]: 5.5 }, SAT)).toBe('5.5 of 5 h, goal met · ideal 8 h');
    expect(says({ [MON]: 8 }, SAT)).toBe('8 of 5 h, ideal');
    expect(says({ [MON]: 1 }, SUN, '2026-10-19')).toBe('1 of 5 h, not reached');
    // The open day's answer counts before it is saved, and taken back it doesn't.
    expect(says({ [MON]: 1 }, THU, THU, 3)).toBe('4 of 5 h, going well');
    expect(says({ [MON]: 1, [THU]: 4 }, THU, THU, null)).toBe('1 of 5 h, far behind');
    expect(line({ [MON]: 1 }, THU).place).toHaveProperty('ring.fill', 0.2);
  });

  test('a month or a year says so, where there is room; a week goes without saying, but for what is left', () => {
    const per = (period: 'week' | 'month' | 'year', direction: 'at_least' | 'at_most') =>
      made({ v: { unit: 'km' }, g: { measure: 'total', period, target: 10, direction }, from: '2025-06-01' });
    expect(per('month', 'at_least').line({ [MON]: 6 }).besides).toEqual(['this month']);
    expect(per('year', 'at_least').line({ [MON]: 6 }).besides).toEqual(['this year']);
    expect(per('week', 'at_least').line({ [MON]: 6 }).besides).toEqual([]);
    expect(per('week', 'at_most').line({ [MON]: 6 }).besides).toEqual(['this week']);
    // Over: the numbers are of a period that ended.
    expect(per('month', 'at_least').line({ [MON]: 6 }, MON, '2026-11-02').besides).toEqual([]);
  });

  test('a limit: what is left, none left, how much over, and at the end what it came to', () => {
    const { says } = made({
      v: { unit: 'cups', decimals: 0 },
      g: { measure: 'total', direction: 'at_most', period: 'week', target: 5 },
    });
    expect(says({ [MON]: 1, [TUE]: 1 }, THU)).toBe('3 cups left, going well · this week');
    expect(says({ [MON]: 5 }, SUN)).toBe('None left, going well · this week');
    expect(says({ [MON]: 7 }, THU)).toBe('2 cups over, past the limit · this week');
    expect(says({ [MON]: 4 }, SUN, '2026-10-19')).toBe('4 of at most 5 cups, goal met');
  });

  test('a number of days, and a yes or no by the week', () => {
    const { says } = made({
      v: { type: 'bool' },
      g: { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' },
    });
    expect(says({ [MON]: 1 }, WED)).toBe('1 of 3 days, going well');
    expect(says({}, THU)).toBe('0 of 3 days, behind');
    const most = made({ v: { type: 'bool' }, g: { target: 1, days_count: 1, days_limit: 'at_most', period: 'week' } });
    expect(most.says({}, THU)).toBe('1 day left, going well · this week');
  });

  test('between two limits: a total says both; a day says where it fell, its value being at the end of the row', () => {
    const total = made({
      v: { unit: 'km' },
      g: { measure: 'total', direction: 'between', period: 'week', target: 20, target_high: 30 },
    });
    expect(total.says({ [MON]: 15 }, THU)).toMatch(/^15, goal 20 to 30 km, /);
    const day = made({ v: { unit: 'kg', decimals: 1 }, g: { direction: 'between', target: 70, target_high: 75 } });
    expect(day.line({ [THU]: 72 }).text).toEqual([{ text: '70 to 75 kg' }]);
    expect(day.line({}).text).toEqual([{ text: '70 to 75 kg' }]);
    expect(day.line({ [THU]: 69 }).text).toEqual([{ text: 'Below 70 kg' }]);
    expect(day.line({ [THU]: 80.5 }).text).toEqual([{ text: 'Above 75 kg' }]);
  });

  test('an average: an amount a day against its goal; a rating as it stands, never as "a day"', () => {
    const water = made({ v: { unit: 'L', decimals: 1 }, g: { measure: 'average', period: 'week', target: 2.5 } });
    expect(water.says({ [MON]: 2, [TUE]: 2 }, WED)).toBe('2 of 2.5 L a day, behind');
    expect(water.says({ [MON]: 3 }, WED)).toBe('3 L a day, going well');
    expect(water.says({}, MON)).toBe('at least 2.5 L a day, going well');
    const phone = made({
      v: { unit: 'h', time_format: 'hm', decimals: 2 },
      g: { measure: 'average', direction: 'at_most', period: 'week', target: 2 },
    });
    expect(phone.says({ [MON]: 1.5 }, TUE)).toBe('1 h 30 a day, going well · at most 2 h · this week');
    const mood = made({
      v: { type: 'scale', min: 0, max: 10, step: 1 },
      g: { measure: 'average', period: 'month', target: 7 },
    });
    expect(mood.says({ [MON]: 6, [TUE]: 7 }, WED)).toBe('average 6.5, behind · at least 7 · this month');
  });

  test('a goal for each day: today against it, and the days of the week', () => {
    const { says } = made({ v: { unit: 'L', decimals: 1 }, g: { target: 2 } });
    expect(says({ [MON]: 2, [TUE]: 1 }, WED)).toBe('2 L or more a day, going well · 1 of 2 days');
    expect(says({ [MON]: 2, [TUE]: 1, [WED]: 1.2 }, WED)).toBe('1.2 of 2 L, going well · 1 of 2 days');
    expect(says({ [MON]: 2, [TUE]: 1, [WED]: 2 }, WED)).toBe('2 of 2 L, goal met · 2 of 3 days');
    // A limit: what is left today, then how much over.
    const cups = made({ v: { unit: 'cups', decimals: 0 }, g: { direction: 'at_most', target: 2 } });
    expect(cups.says({ [WED]: 1 }, WED)).toBe('1 cups left, goal met · 1 of 1 day');
    expect(cups.says({ [WED]: 3 }, WED)).toBe('1 cups over, past the limit · 0 of 1 day');
    // A yes says itself at the end of the row: only the days are left to say.
    expect(made({ v: { type: 'bool' }, g: { target: 1 } }).says({ [MON]: 1, [TUE]: 1 }, WED)).toBe(
      '2 of 2 days, going well',
    );
  });

  test('set weekdays: a day it doesn’t ask for says so, with no sign and no word', () => {
    const { line, says } = made({ v: { type: 'bool' }, g: { target: 1, weekdays: 0b0000101 } }); // Monday and Wednesday
    expect(line({ [MON]: 1 }, THU)).toMatchObject({ state: null, word: null });
    expect(says({ [MON]: 1, [WED]: 1 }, THU)).toBe('Not today · 2 of 2 days');
    expect(says({ [MON]: 1 }, TUE, THU)).toMatch(/^Not asked that day/);
  });

  test('every N days: which day it is on, late, done, and never done', () => {
    const { says } = made({ v: { type: 'bool' }, g: { target: 1, every_days: 14 } });
    expect(says({}, THU)).toBe('Not done yet');
    expect(says({ '2026-10-10': 1 }, THU)).toBe('Day 5 of 14, going well · next on 24 Oct');
    expect(says({ [THU]: 1 }, THU)).toMatch(/^Done, goal met · next on 29 Oct$/);
    expect(says({ '2026-09-28': 1 }, THU)).toMatch(/^3 days late, (behind|far behind)$/);
  });

  test('none at all: the days without, the next mark, and a slip starts again', () => {
    const { says } = made({ v: { type: 'bool' }, g: { direction: 'none', target: null }, from: '2026-10-10' });
    expect(says({}, THU)).toMatch(/^\d+ days without, going well · next mark 7$/);
    expect(says({ [THU]: 1 }, THU)).toBe('The count starts again');
  });

  test('a first, broken period has no word: it says when the first full one starts', () => {
    const { line, says } = made({
      v: { unit: 'km' },
      g: { measure: 'total', period: 'week', target: 20 },
      from: WED,
    });
    expect(line({ [WED]: 5 }, THU)).toMatchObject({ state: null, word: null });
    expect(says({ [WED]: 5 }, THU)).toBe('5 of 20 km · first full week from 19 Oct');
    // Met all the same, it says so.
    expect(line({ [WED]: 20 }, THU).state).toBe('met');
  });

  test('in Spanish, one thing left and more', () => {
    const { says } = made({
      v: { unit: 'L', decimals: 1 },
      g: { measure: 'total', direction: 'at_most', period: 'week', target: 5 },
    });
    setLanguage('es');
    expect(says({ [MON]: 4 }, SUN)).toBe('Queda 1 L, va bien · esta semana');
    expect(says({ [MON]: 2.5 }, SUN)).toBe('Quedan 2,5 L, va bien · esta semana');
    expect(says({ [MON]: 5 }, SUN)).toBe('No queda nada, va bien · esta semana');
  });

  test('every goal the creator can make has a ring, numbers and no word for a day not answered, in both languages', () => {
    const cases = everyGoal(START);
    expect(cases.length).toBeGreaterThan(300);
    for (const lang of ['en', 'es'] as const) {
      setLanguage(lang);
      for (const { name, def } of cases.filter((_, i) => lang === 'en' || i % 5 === 0)) {
        const line = rowLine(def, THU, undefined, logSource(new Map(), THU));
        expect(line.place, name).toHaveProperty('ring');
        const text = lineText(line);
        expect(text.length, name).toBeGreaterThan(0);
        expect(text, name).not.toMatch(/row\.|NaN|undefined|null|\{\{|not answered|not rated|not logged|sin respond/i);
        expect(line.state === null, name).toBe(line.word === null);
      }
    }
  });
});

describe('without a goal', () => {
  test('a rating or a time: the average of the last 7 days, and how it changed from the 7 before', () => {
    const { line } = made({ v: { type: 'scale', min: 0, max: 10, step: 1 } });
    const log = { ...both('2026-10-02', 7, 5), ...both('2026-10-09', 7, 6) };
    expect(line(log, THU)).toMatchObject({
      word: null,
      text: [{ text: '6 on average' }],
      change: { up: true, text: '1' },
      besides: [],
    });
    expect(line(both('2026-10-09', 7, 6), THU).change).toBeNull(); // nothing before to compare it with
    expect(line({ ...both('2026-10-02', 7, 6), ...both('2026-10-09', 7, 6) }, THU).change).toBeNull();
    expect(line({}, THU).text).toEqual([]); // nothing logged: nothing said
    expect(lineText(line(log, THU))).toBe('6 on average · +1');
  });

  test('a total: what the last 7 days add up to, or those since it began', () => {
    const v = { unit: 'km' };
    const metric = { summary: 'total' } as const;
    expect(made({ v, metric }).says(both('2026-10-09', 7, 2), THU)).toBe('14 km in 7 days');
    expect(made({ v, metric, from: WED }).says({ [WED]: 2 }, THU)).toBe('2 km in 2 days');
  });

  test('a yes or no: its days out of 7; levels: the days at the best one, or above the lowest', () => {
    expect(made({ v: { type: 'bool' } }).says({ [MON]: 1, [TUE]: 0, [WED]: 1 }, THU)).toBe('2 days in 7');
    const levelled = (better: Better) => {
      const m = made({ v: { type: 'level' }, metric: { better }, levels: ['None', 'Some', 'A lot'] });
      const at = (i: number) => ({ value: { value: null, level_id: m.named[i]!.id, version_id: m.version.id } });
      return m.line({ [MON]: at(0), [TUE]: at(2), [WED]: at(2) }, THU).text;
    };
    expect(levelled('higher')).toEqual([{ text: 'A lot', user: true }, { text: ' 2 days in 7' }]);
    expect(levelled('lower')).toEqual([{ text: 'None', user: true }, { text: ' 1 day in 7' }]);
    expect(
      levelled('neither')
        .map((p) => p.text)
        .join(''),
    ).toBe('Above None 2 days in 7');
  });

  test('a day before its first has nothing to say', () => {
    const { line } = made({ v: { unit: 'km' }, from: WED });
    expect(line({ [WED]: 3 }, MON, THU)).toMatchObject({ text: [], word: null, change: null });
  });
});

test('a line is kept until its own metric or the language changes: a tap on one works out no other', () => {
  seedStore({ log: [logged(START, { sleep: 7 })] }); // so today's values don't move where the data starts
  const lines = () => ['sleep', 'coffee', 'happy'].map((key) => keptLine(defOf(key), THU));
  const before = lines();
  expect(lines()).toEqual(before);
  putLogDay(THU, logged(THU, { coffee: 2 }));
  const after = lines();
  expect(after.map((line, i) => line === before[i])).toEqual([true, false, true]);
  expect(after[1]).toEqual(rowLine(defOf('coffee'), THU, undefined));
  setLanguage('es');
  expect(lines().map((line, i) => line === after[i])).toEqual([false, false, false]);
});

/** The same value on each of `count` days. */
const both = (from: Day, count: number, value: number): Record<Day, number> =>
  Object.fromEntries(Object.keys(everyDay(from, count, () => ({}) as DayLog)).map((d) => [d, value]));
