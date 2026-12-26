// Levels by week, month or year: what a column has in it for every way a first level can be "nothing" or something that
// happened, for any number of levels, and when the levels or the goal changed on the way.
import { beforeEach, describe, expect, test } from 'vitest';
import { isFirstNothing } from '../metrics/levels';
import type { Better, Day, MetricVersionRow } from '../model/types';
import { dayValues, shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, picked, TestMetric } from '../testing/metric';
import { addDays, listDays } from '../util';
import { amountsOf, type AmountGran } from './amounts';
import { capsuleValue, partsText } from './amountWords';
import { columnGran, sparkOf, type CardRoom } from './cards';
import { amountInput, amountLegend } from './draw';
import { capsuleLabel } from './label';
import { shownRange, type RangeChoice } from './range';
import { mainSeries, type AmountSeries } from './series';

const TODAY = '2026-12-08'; // a Tuesday
const START = '2026-01-01';

beforeEach(() => fakeToday(TODAY));

const rangeOf = (range: RangeChoice, from = '', to = '', start = START) =>
  shownRange({ range, at: '', from, to }, TODAY, start)!;

interface Made {
  names?: string[];
  better?: Better;
  none?: boolean;
  blank?: Partial<MetricVersionRow>;
}

/** Levels since 1 January, each day at the place `at` says, from the lowest; null for a day not answered. */
function levels(
  { names = ['Bad', 'OK', 'Good'], better = 'neither', none, blank }: Made,
  at: (day: Day) => number | null,
) {
  const m = new TestMetric({ name: 'Sleep', better });
  const all = names.map((name) => m.level(name));
  const v = m.version(START, { type: 'level', when_blank: 'blank', ...blank });
  if (none) m.goal(START, { direction: 'none', target: null });
  const log = listDays(START, TODAY).flatMap((day) => {
    const i = at(day);
    return i === null ? [] : [loggedOn(day, [m, picked(v, all[i]!)])];
  });
  seedMetrics([m], log);
  return m;
}
const of = (m: TestMetric, day = TODAY): Shown => shownOf(m.def, day)!;
const columns = (s: Shown, range: RangeChoice, gran: AmountGran) => {
  const amounts = amountsOf(s, rangeOf(range), gran)!;
  return { amounts, parts: amounts.parts! };
};
/** Monday to Friday OK, Saturday good, Sunday bad. */
const byWeekday = (day: Day) => [2, 0][(new Date(day).getUTCDay() + 1) % 7] ?? 1;

describe('is the first level nothing?', () => {
  const cases: [string, Made, boolean][] = [
    ['a goal of "none at all"', { none: true, better: 'higher' }, true],
    ['less is better', { better: 'lower' }, true],
    ['neither, and a blank day counts as it', { blank: { when_blank: 'default' } }, true],
    ['neither, and a blank day stays blank', {}, false],
    ['neither, and a blank day is asked for', { blank: { when_blank: 'default', required: 1 } }, false],
    ['more is better', { better: 'higher' }, false],
    ['more is better, though a blank day counts as it', { better: 'higher', blank: { when_blank: 'default' } }, false],
  ];
  test.each(cases)('%s', (_, made, nothing) => {
    const m = levels(made, byWeekday);
    expect(isFirstNothing(m.def, TODAY)).toBe(nothing);
    const s = of(m);
    const { amounts, parts } = columns(s, '6m', 'week');
    const week = amounts.capsules.findIndex((c) => c.first === '2026-11-30');
    if (nothing) {
      // Its days are neither in the column nor in its number.
      expect(parts.levels.map((l) => [l.name, l.tone])).toEqual([['OK', 0.42], ['Good', 1]]); // prettier-ignore
      expect(amounts.capsules[week]!.value).toBe(6);
      expect(parts.days[week]).toEqual([5, 1]);
      expect(partsText(amounts, week)).toBe('5 ok · 1 good');
    } else {
      expect(parts.levels.map((l) => [l.name, l.tone])).toEqual([['Bad', null], ['OK', 0.42], ['Good', 1]]); // prettier-ignore
      expect(amounts.capsules[week]!.value).toBe(7);
      expect(parts.days[week]).toEqual([1, 5, 1]);
      expect(partsText(amounts, week)).toBe('1 bad · 5 ok · 1 good');
    }
    expect(parts.slips).toBe(!!made.none);
    // On its card, only the columns by month have a number, and only where the first level is nothing.
    const card = (range: RangeChoice) => {
      const spark = sparkOf(s, rangeOf(range))!;
      return spark.kind === 'columns' ? spark.drawing : null;
    };
    expect([card('6m')!.over, card('6m')!.most]).toEqual([null, 7]);
    expect([card('year')!.over !== null, card('year')!.most]).toEqual([nothing, null]);
  });
});

test('from 2 to 10 levels, the parts go from 42% to the whole colour in equal steps', () => {
  for (let n = 2; n <= 10; n++) {
    const names = Array.from({ length: n }, (_, i) => 'Level ' + i);
    for (const better of ['higher', 'lower'] as const) {
      const { parts } = columns(of(levels({ names, better }, (day) => Number(day.slice(8)) % n)), 'year', 'month');
      const tones = parts.levels.flatMap((l) => (l.tone === null ? [] : [l.tone]));
      expect(tones).toHaveLength(n - 1); // the first is empty, or not there at all
      expect(tones.at(-1)).toBe(1);
      if (n > 2) expect(tones[0]).toBeCloseTo(0.42);
      const steps = tones.slice(1).map((t, i) => t - tones[i]!);
      for (const step of steps) expect(step).toBeCloseTo(0.58 / (n - 2));
      expect(parts.levels[0]!.tone === null).toBe(better === 'higher');
    }
  }
});

test('its columns have every day once, and what a card’s figure counts where the first level is nothing', () => {
  const at = (day: Day) => (day.endsWith('7') ? null : Number(day.slice(8)) % 3);
  for (const better of ['higher', 'lower'] as const) {
    const s = of(levels({ better }, at));
    const { amounts, parts } = columns(s, 'year', 'month');
    parts.days.forEach((days, i) => {
      expect(days.reduce((a, b) => a + b, 0)).toBe(amounts.capsules[i]!.value ?? 0);
    });
    const total = amounts.capsules.reduce((a, c) => a + (c.value ?? 0), 0);
    const logged = dayValues(s, START, TODAY).v.filter((v) => v !== null).length;
    expect(total).toBe(better === 'lower' ? statOf(s, START, TODAY).value : logged);
  }
});

describe('when something changed on the way', () => {
  test('a level added, and one retired that days were logged with: each keeps one tone, by its place among all', () => {
    const m = new TestMetric({ name: 'Mood', better: 'higher' });
    const bad = m.level('Bad', { score: 0 });
    const fair = m.level('Fair', { score: 1, retired_from: '2026-06-01' });
    const good = m.level('Good', { score: 2 });
    const great = m.level('Great', { score: 3, from_day: '2026-06-01' });
    const v = m.version(START, { type: 'level', when_blank: 'blank' });
    const days: [Day, typeof bad][] = [['2026-05-04', fair], ['2026-05-05', good], ['2026-07-06', great], ['2026-07-07', bad]]; // prettier-ignore
    seedMetrics([m], days.map(([day, l]) => loggedOn(day, [m, picked(v, l)]))); // prettier-ignore
    const { parts } = columns(of(m), 'year', 'month');
    expect(parts.levels.map((l) => [l.name, l.tone === null ? null : +l.tone.toFixed(2)])).toEqual([
      ['Bad', null],
      ['Fair', 0.42],
      ['Good', 0.71],
      ['Great', 1],
    ]);
    expect([parts.days[4], parts.days[6]]).toEqual([[0, 1, 1, 0], [1, 0, 0, 1]]); // prettier-ignore
    // Never logged in the range, a retired one isn't there.
    expect(columns(of(m), '6m', 'week').parts.levels.map((l) => l.name)).toEqual(['Bad', 'Good', 'Great']);
  });

  test('the goal at the range’s end says it for the whole drawing', () => {
    const m = levels({ better: 'higher' }, byWeekday);
    m.goal('2026-12-01', { direction: 'none', target: null });
    const { parts } = columns(of(m), '6m', 'week');
    expect([parts.nothing, parts.slips, parts.levels.length]).toEqual(['Bad', true, 2]);
  });
});

test('a circle a day up to three months, then a column a week, and a month from a year on', () => {
  const each = (range: RangeChoice, start = START) => columnGran(rangeOf(range, '', '', start));
  expect((['week', 'month', '3m', '6m', 'year', 'all'] as const).map((r) => each(r))).toEqual([null, null, null, 'week', 'month', 'month']); // prettier-ignore
  // A log that is ten days old: six months are six months, and all of it is by day.
  expect([each('6m', '2026-11-29'), each('all', '2026-11-29')]).toEqual(['week', null]);
  // Two dates by their length.
  const custom = (days: number) => columnGran(rangeOf('custom', addDays(TODAY, 1 - days), TODAY));
  expect([7, 45, 92, 93, 200, 201].map(custom)).toEqual([null, null, null, 'week', 'week', 'month']);
});

test('months that don’t fit in the card are years, and its number is over each one or over none', () => {
  fakeToday(TODAY);
  const m = new TestMetric({ name: 'Alcohol', better: 'lower' });
  const [, some] = ['None', 'Some'].map((name) => m.level(name));
  const v = m.version('2018-01-01', { type: 'level', when_blank: 'default' });
  seedMetrics([m], listDays('2018-01-01', TODAY).map((d) => loggedOn(d, [m, picked(v, some!)]))); // prettier-ignore
  const card = (room: CardRoom, start: Day) => {
    const spark = sparkOf(of(m), shownRange({ range: 'all', at: '', from: '', to: '' }, TODAY, start)!, room)!;
    return spark.kind === 'columns' ? spark.drawing : null;
  };
  expect(card('wide', '2018-01-01')!.amounts.gran).toBe('year'); // 108 months, and it holds 67
  expect(card('wide', '2024-01-01')!.amounts.gran).toBe('month');
  expect(card('wide', '2024-01-01')!.over).toBeNull(); // 36 numbers of two digits have no room
  expect(card('wide', '2026-01-01')!.over!.slice(0, 3)).toEqual(['31', '28', '31']);
  expect(card('phone', '2026-01-01')!.over).toBeNull();
});

test('what a column says when it is pointed at, on its card and in the main chart, and what its parts are called', () => {
  // OK every day of the first ten of a month, good on the 11th, and none of the rest answered but the 12th, bad.
  const at = (day: Day) => { const d = Number(day.slice(8)); return d <= 10 ? 1 : d === 11 ? 2 : d === 12 ? 0 : null; }; // prettier-ignore
  const made = { names: ['None', 'Low', 'High'], none: true };
  const s = of(levels(made, at));
  const main = mainSeries(rangeOf('year'), [s], 'month') as AmountSeries;
  const amounts = main.amounts!;
  expect(capsuleValue(s, amounts, 10)).toBe('11 slips');
  expect(capsuleLabel(s, amounts, 10)).toMatchObject({ value: { text: '11 slips' }, lines: ['10 low · 1 high'] });
  expect(amountInput(main, amounts).over(20)!.at(10)).toBe('11');
  const legend = (a: typeof amounts) =>
    amountLegend(a, { events: false, changes: false }).map((i) => [i.text, i.swatch.kind, !!i.user]);
  expect(legend(amounts)).toEqual([['Low', 'level', true], ['High', 'level', true]]); // prettier-ignore
  // A week with nothing but the first level is a dot, named as that level.
  const quiet = of(levels(made, () => 0));
  expect(legend((mainSeries(rangeOf('6m'), [quiet], 'week') as AmountSeries).amounts!)[0]).toEqual(['None', 'zero', true]); // prettier-ignore

  // Where the first level happened, a column has all its days and no number over it.
  const night = of(levels({ better: 'higher' }, at));
  const nights = mainSeries(rangeOf('year'), [night], 'month') as AmountSeries;
  expect(capsuleLabel(night, nights.amounts!, 10)).toMatchObject({
    value: { text: '12 days' },
    lines: ['1 bad · 10 ok · 1 good'],
  });
  expect(amountInput(nights, nights.amounts!).over(20)).toBeNull();
});
