// A number beside its goal (apart.ts): rounded, it never reads as the other result. Checked by reading back what was
// written, as a person does, on made-up numbers next to made-up goals.
import { beforeEach, describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { goalSummary, shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays, type Spelling } from '../util';
import { amountsOf } from './amounts';
import {
  askedBy,
  askedOne,
  bothBeside,
  digitsApart,
  figureBeside,
  numBeside,
  readsMet,
  shortBeside,
  type Asked,
} from './apart';
import { calendarOf } from './calendar';
import { headlineOf } from './headline';
import { averageLabel, capsuleLabel } from './label';
import { monthRow, monthsOf } from './months';
import { monthRange, shownRange } from './range';

const CUPS: Spelling = { unit: 'cups', time_format: null, decimals: null };
const TIME: Spelling = { unit: 'h', time_format: 'hm', decimals: null };

/** What a person reads: "1,199.6 cups", "7 h 29 min". */
function readBack(text: string): number {
  const time = /^(?:(\d+) h)? ?(?:(\d+)(?: min)?)?$/.exec(text);
  if (time && / h| min/.test(text)) return Number(time[1] ?? 0) + Number(time[2] ?? 0) / 60;
  return Number(/^-?[\d,.]+/.exec(text)![0].replaceAll(',', ''));
}

describe('a number that rounds to its goal', () => {
  test('a limit of 2 passed with 2.03 is never "2"', () => {
    const asked = askedOne(2.03, 2, true);
    expect(asked.met).toBe(false);
    expect(figureBeside(2.03, asked, 1)).toBe('2.03');
    expect(numBeside(CUPS, 2.03, asked)).toBe('2.03 cups');
    expect(numBeside(CUPS, 2.03, asked, 1)).toBe('2.03 cups');
    expect(numBeside(CUPS, 2.0004, askedOne(2.0004, 2, true))).toBe('2.0004 cups');
  });

  test('one that reads right keeps its usual decimals', () => {
    expect(figureBeside(1.97, askedOne(1.97, 2, true), 1)).toBe('2'); // under its limit, as it reads
    expect(figureBeside(2.04, askedOne(2.04, 2, false), 1)).toBe('2'); // reached, as it reads
    expect(figureBeside(2.13, askedOne(2.13, 2, true), 1)).toBe('2.1');
    expect(figureBeside(2.03, null, 1)).toBe('2');
  });

  test('something to reach that is a little short, and both sides of "stay between"', () => {
    expect(numBeside(CUPS, 1.996, askedOne(1.996, 2, false))).toBe('1.996 cups');
    expect(numBeside({ unit: 'kg' }, 75.004, askedBy(75.004, 70, 75))).toBe('75.004 kg');
    expect(numBeside({ unit: 'kg' }, 69.998, askedBy(69.998, 70, 75))).toBe('69.998 kg');
    expect(numBeside({ unit: 'kg' }, 74.998, askedBy(74.998, 70, 75))).toBe('75 kg');
  });

  test('from 1,000 on, where numbers are written whole', () => {
    expect(numBeside({ unit: 'kcal' }, 1199.6, askedOne(1199.6, 1200, false))).toBe('1,199.6 kcal');
    expect(numBeside({ unit: 'kcal' }, 1199.4, askedOne(1199.4, 1200, false))).toBe('1,199 kcal');
  });

  test('a time goes to the minute on its own side', () => {
    expect(numBeside(TIME, 7.4999, askedOne(7.4999, 7.5, false))).toBe('7 h 29 min');
    expect(shortBeside(TIME, 4.004, askedOne(4.004, 4, true))).toBe('4 h 01');
    expect(numBeside(TIME, 7.5, askedOne(7.5, 7.5, false))).toBe('7 h 30 min');
  });

  test('beside what was asked, both have the decimals that tell them apart', () => {
    expect(bothBeside(CUPS, 1.996, 2, false, null)).toEqual({ bare: '1.996', full: '1.996 cups', of: '2 cups' });
    const close = bothBeside({ unit: 'h' }, 12.856, 90 / 7, false, false);
    expect(close).toEqual({ bare: '12.856', full: '12.856 h', of: '12.857 h' });
  });

  test('when another rule decided, no decimals can say so, and it is written as ever', () => {
    expect(figureBeside(2.03, { low: null, high: 2, met: true }, 1)).toBe('2');
    expect(figureBeside(1.5, { low: null, high: 2, met: false }, 1)).toBe('1.5');
    expect(digitsApart(1.5, { low: null, high: 2, met: false }, 1)).toBeNull();
  });
});

test('whatever the number and the goal, what is read says what happened', () => {
  const pick = seeded(31).next;
  const spelled: Spelling[] = [CUPS, TIME, { unit: null, decimals: 3 }];
  for (let i = 0; i < 6000; i++) {
    const v = spelled[i % spelled.length]!;
    const size = 10 ** Math.floor(pick() * 5);
    // As a goal is typed: with two decimals at most, and a time to the minute.
    const goal = v === TIME ? Math.round(pick() * 24 * 60) / 60 : Math.round(pick() * size * 100) / 100;
    const off = (pick() < 0.5 ? -1 : 1) * 10 ** -(1 + Math.floor(pick() * 4)) * pick();
    const n = Math.round((goal + (pick() < 0.2 ? 0 : off)) * 1e5) / 1e5;
    if (n < 0) continue;
    const asked: Asked = [
      askedOne(n, goal, true),
      askedOne(n, goal, false),
      askedBy(n, goal, goal + 1),
      askedBy(n, goal > 1 ? goal - 1 : 0, goal),
    ][i % 4]!;
    const text = numBeside(v, n, asked);
    // The minute has the last word on a time, whose goal is read to the minute as well.
    expect(readsMet(asked, readBack(text)), `${text}, ${n} against ${JSON.stringify(asked)}`).toBe(asked.met);
    if (v === TIME) continue;
    for (const digits of [1, 2] as const) {
      const alone = figureBeside(n, asked, digits);
      expect(readsMet(asked, readBack(alone)), `${alone}, ${n} against ${JSON.stringify(asked)}`).toBe(asked.met);
    }
  }
});

describe('on the page', () => {
  const TODAY = '2026-12-24'; // a Thursday
  beforeEach(() => fakeToday(TODAY));

  /** An amount logged since 1 June with what `value` gives each day. */
  function amount(
    value: (day: Day, i: number) => number,
    goal: Partial<MetricGoalRow>,
    summary: 'total' | 'average' = 'total',
    version: Partial<MetricVersionRow> = {},
  ): Shown {
    const m = new TestMetric({ name: 'Coffee', summary });
    const v = m.version('2026-06-01', { type: 'number', unit: 'cups', when_blank: 'blank', ...version });
    m.goal('2026-06-01', goal);
    seedMetrics(
      [m],
      listDays('2026-06-01', TODAY).map((d, i) => loggedOn(d, [m, typed(v, value(d, i))])),
    );
    return shownOf(m.def, TODAY)!;
  }
  const LIMIT = { direction: 'at_most', target: 2 } as const;
  const november = shownRange(monthRange('2026-11-01', TODAY), TODAY, '2026-06-01')!;
  const cell = (s: Shown, month: number) => monthRow(s.def, 2026, monthsOf(2026))!.cells[month - 1]!;

  test('a limit of 2 a day passed with 2.03: in Months, on the card, in the label and in the totals', () => {
    // 29 days of 2 and one of 3.
    const s = amount((d) => (d === '2026-11-10' ? 3 : 2), LIMIT);
    expect(cell(s, 11)).toMatchObject({ text: '2.03', status: 'low', side: 'over' });
    expect(cell(s, 11).says).toContain('2.03 cups');
    expect(cell(s, 10)).toMatchObject({ text: '2', status: 'ok' });
    expect(headlineOf(s, november, null).sub).toContain('2.03 cups');
    expect(goalSummary(s, '2026-11-01', '2026-11-30')!.text).toContain('2.03 cups');
    const half = shownRange({ range: '6m', at: '', from: '', to: '' }, TODAY, '2026-06-01')!;
    const weeks = amountsOf(
      amount((d) => (d === '2026-11-10' ? 2.2 : 2), LIMIT),
      half,
      'week',
    )!;
    const i = weeks.capsules.findIndex((c) => c.first === '2026-11-09');
    expect(weeks.capsules[i]!.past).toBe(true);
    expect(capsuleLabel(s, weeks, i).value.text).toBe('2.03 cups a day on average');
  });

  test('a week and a month of an amount to reach, a hair short', () => {
    const weekly = amount((_, i) => (i % 7 === 0 ? 0.996 : i % 7 < 5 ? 1 : 0), {
      measure: 'total',
      period: 'week',
      target: 5,
    });
    const month = calendarOf(weekly, '2026-11-01', '2026-11-30', '2026-11-30');
    expect(month.weeks!.map((w) => w.tally?.text)).toContain('4.996 cups');
    expect(month.weeks!.find((w) => w.tally)!.tally).toMatchObject({ short: '4.996', mark: { status: 'missed' } });
    const monthly = amount(() => 1.9999, { measure: 'total', period: 'month', target: 60 });
    expect(cell(monthly, 11)).toMatchObject({ text: '59.997', status: 'low' });
    expect(statOf(monthly, '2026-11-01', '2026-11-30').main).toBe('59.997 cups');
  });

  test('the average of a line, on its card and in its label', () => {
    const s = amount((d) => (d === '2026-11-10' ? 7.4 : 7.5), { target: 7.5 }, 'average', { unit: 'h' });
    expect(cell(s, 11)).toMatchObject({ text: '7.497', status: 'low' });
    expect(headlineOf(s, november, null).figure).toBe('7.497');
    expect(averageLabel(s, 'month', '2026-11-01', '2026-11-30', 7.4967).value.text).toBe('average 7.497 h');
  });

  test('however close a month comes, its number and its sign say the same', () => {
    const pick = seeded(77);
    const goals: Partial<MetricGoalRow>[] = [
      LIMIT,
      { direction: 'at_least', target: 2 },
      { measure: 'average', period: 'week', target: 2 },
      { measure: 'total', period: 'week', direction: 'at_most', target: 14 },
      { measure: 'total', period: 'week', target: 14 },
      { measure: 'total', period: 'month', target: 60 },
      { measure: 'total', period: 'month', direction: 'at_most', target: 60 },
    ];
    let close = 0;
    for (const goal of goals)
      for (let k = 0; k < 6; k++) {
        const size = 10 ** -(1 + Math.floor(pick.next() * 3));
        const s = amount(() => Math.round((2 + (pick.next() - 0.5) * size) * 1000) / 1000, goal);
        for (const c of monthRow(s.def, 2026, monthsOf(2026))!.cells) {
          if (!c?.asked || c.n === null || c.status === 'neutral') continue;
          // Where the number itself says the other thing (every week was met), no decimals can help.
          if (readsMet(c.asked, c.n) !== c.asked.met) continue;
          expect(readsMet(c.asked, readBack(c.text)), `${c.text}: ${JSON.stringify([goal, c.n])}`).toBe(c.asked.met);
          close++;
        }
      }
    expect(close).toBeGreaterThan(150);
  });
});
