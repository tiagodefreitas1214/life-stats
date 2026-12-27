// The parts of Stats say the same of the same days.
// - The card and the chart, of a goal: on the demo, over all time, every metric whose goal is judged by the day, the week
//   or the month gives the same two numbers on its card ("goal met in 15 of 22 weeks") as its chart does place by place,
//   read one at a time: 15 weeks with the goal's sign, of the 22 that are over, undecided ones too.
// - A cell of Months at a glance, the card and the chart, of a month: on random days of every kind of goal.
import { expect, test } from 'vitest';
import { DEFS, dataStartDay, setDefinitions, setLog } from '../data';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import { LocalRepository } from '../repository/local';
import { seeded } from '../demo/random';
import { SETTING_OPTIONS } from '../settings/options';
import type { LoggedValue } from '../metrics/reading';
import type { Day } from '../model/types';
import type { LoggedDay } from '../repository/types';
import { goalSummary, shownOf } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics, seedStore } from '../testing/fixtures';
import { everyGoal } from '../testing/goals';
import type { TestMetric } from '../testing/metric';
import { listDays } from '../util';
import { calendarOf } from './calendar';
import { dotsFor } from './dots';
import { between } from './fixtures';
import { headlineOf } from './headline';
import { monthRow, monthsOf, type MonthCell } from './months';
import { monthRange, shownRange } from './range';
import { placeRead } from './read';
import { mainSeries } from './series';

const TODAY = '2026-12-22'; // a Tuesday: a week and a month still running

/** "15 of 22", from the card's words; null when they say nothing of the goal. */
const numbers = (text: string, after: RegExp): string | null => text.match(after)?.slice(1, 3).join(' of ') ?? null;

test(
  'on the demo, the card and the chart give the same two numbers in the goal’s own period',
  { timeout: 60_000 },
  async () => {
    fakeToday(TODAY);
    const db = await memoryDriver();
    await fillDemo(db, { today: TODAY, days: 150 });
    const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
    seedStore({ repository: repo });
    setDefinitions(await repo.getDefinitions());
    setLog(await repo.getLog());
    const from = dataStartDay()!;
    const compared: string[] = [];
    for (const def of DEFS!.metrics) {
      const goal = goalOn(def, TODAY);
      const s = shownOf(def, TODAY);
      if (!s || !goal || goal.direction === 'none' || goal.every_days !== null) continue;
      const period = judgedOver(goal);
      if (period === 'year') continue;
      const chart = mainSeries(between(from, TODAY), [s], period)!;
      expect(chart.gran).toBe(period);
      // The days of a yes or no asked for each day are said once: "19 of 21 days".
      const text = goalSummary(s, from, TODAY)!.text;
      const card = numbers(text, /goal met (?:in|on) (\d+) of (\d+)/i) ?? numbers(text, /^(\d+) of (\d+) days/);
      const places = chart.kind === 'amounts' ? chart.amounts!.capsules : chart.list[0]!.buckets;
      const read = places.map((_, i) => placeRead(chart, i).metrics[0]!);
      const undecided = (l: { text: string }) => l.text === t('series.undecided');
      const over = read.filter((r) => (r.mark ? !r.mark.open : r.lines.some(undecided)));
      const met = (r: (typeof read)[number]) => r.mark?.status === 'ok' || r.mark?.status === 'good';
      const said = over.filter(met).length + ' of ' + over.length;
      expect([def.metric.name, said]).toEqual([def.metric.name, card]);
      compared.push(def.metric.name);
    }
    // Every kind of goal the demo has: averages, totals, days a week or a month, daily marks and limits.
    expect(compared).toEqual(
      expect.arrayContaining(['Sleep', 'Water', 'Energy', 'Phone screen time', 'Diet', 'Coffee']),
    );
    expect(compared.length).toBeGreaterThanOrEqual(12);
  },
);

test('in a year, a month of the calendars has the number that fills its circle on the card', async () => {
  fakeToday(TODAY);
  const db = await memoryDriver();
  await fillDemo(db, { today: TODAY, days: 200 });
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  seedStore({ repository: repo });
  setDefinitions(await repo.getDefinitions());
  setLog(await repo.getLog());
  const range = shownRange({ range: 'year', at: '', from: '', to: '' }, TODAY, dataStartDay()!)!;
  const compared = new Set<string>();
  for (const def of DEFS!.metrics) {
    const s = shownOf(def, TODAY);
    const chart = s && mainSeries(range, [s], null);
    if (chart?.kind !== 'calendar') continue;
    const { months } = calendarOf(s!, range.first, range.to, range.last, true);
    dotsFor(s!, range)!.dots.forEach(({ dot, done, counted }, k) => {
      const { tally } = months[k]!;
      if (!tally) return;
      const slips = dot === 'slip' || dot === 'clean';
      expect([def.metric.name, k, tally.short]).toEqual([def.metric.name, k, String(slips ? counted - done : done)]);
      compared.add(def.metric.name);
    });
  }
  // A yes or no, levels whose first one is nothing, and one to do without.
  expect([...compared]).toEqual(expect.arrayContaining(['Exercise', 'Anger', 'Alcohol']));
});

/** The first number of some words: "1,234.5 h" is 1234.5, "No slips" is 0. */
const numberIn = (text: string): number => Number(text.match(/-?[\d,]*\.?\d+/)?.[0].replaceAll(',', '') ?? 0);

test('a month has the same number and the same sign in its cell, on the card and on the chart, for every kind of goal', () => {
  fakeToday(TODAY);
  const START: Day = '2026-05-20';
  const random = seeded(262);
  // One in nine, and every "none at all": there are few, and they have figures of their own.
  const cases = everyGoal(START).filter(({ kind }, k) => k % 9 === 0 || kind === 'none');
  const kinds = new Set<string>();
  let cells = 0;
  for (let k = 0; k < cases.length; k++) {
    const { def, name, answer, kind } = cases[k]!;
    const version = def.versions[0]!;
    const goal = def.goals[0]!;
    const often = [0.3, 0.8, 1][k % 3]!;
    const [low, high] = [version.min ?? 0, version.max ?? Math.max(10, 2 * (goal.target ?? 5))];
    const value = (): LoggedValue => {
      const at = random.next();
      const level_id = answer === 'level' ? def.levels[Math.floor(at * def.levels.length)]!.id : null;
      const n = answer === 'bool' ? Math.round(at) : Math.round(low + at * (high - low));
      return { value: level_id ? null : n, level_id, version_id: version.id };
    };
    const log = listDays(START, TODAY)
      .filter(() => random.next() < often)
      .map((day): LoggedDay => {
        const v = value();
        return version.increment === null
          ? { day, values: { [def.metric.id]: v }, taps: {} }
          : { day, values: {}, taps: { [def.metric.id]: [{ amount: v.value!, version_id: version.id }] } };
      });
    seedMetrics([{ def } as TestMetric], log);
    const s = shownOf(def, TODAY)!;
    const chart = mainSeries(shownRange({ range: 'year', at: '', from: '', to: '' }, TODAY, START)!, [s], 'month')!;
    for (const cell of monthRow(def, 2026, monthsOf(2026))!.cells) {
      if (!cell || cell.n === null) continue;
      cells++;
      kinds.add(cell.figure + ' ' + kind);
      const at = [name, cell.month.key];
      const range = shownRange(monthRange(cell.month.first, TODAY), TODAY, START)!;
      const card = headlineOf(s, range, null);
      const judged = card.goal?.mark && card.goal.mark.status !== 'neutral' ? card.goal.mark : null;
      expect([...at, cell.status === 'neutral' ? null : cell.status]).toEqual([...at, judged?.status ?? null]);
      expect([...at, ...near(cell, onCard(cell, card), onChart(cell, chart))]).toEqual([...at, true, true]);
    }
  }
  expect(cells).toBeGreaterThan(800);
  // Every figure a cell can have was compared.
  expect(new Set([...kinds].map((x) => x.split(' ')[0]))).toEqual(
    new Set(['average', 'day', 'week', 'month', 'daysAWeek', 'share', 'slips', 'asked', 'times']),
  );
}, 60_000);

test('the same days never have two answers: two dates picked beside each range that shows them, for every goal', () => {
  fakeToday(TODAY);
  const START: Day = '2026-05-20';
  const random = seeded(824);
  const cases = everyGoal(START);
  let compared = 0;
  for (let k = 0; k < cases.length; k += 23) {
    const { def, name, answer } = cases[k]!;
    const version = def.versions[0]!;
    const log = listDays(START, TODAY)
      .filter(() => random.next() < 0.7)
      .map((day): LoggedDay => {
        const level_id = answer === 'level' ? def.levels[Math.floor(random.next() * def.levels.length)]!.id : null;
        const value = level_id ? null : Math.round(random.next() * (answer === 'bool' ? 1 : (version.max ?? 10)));
        return { day, values: { [def.metric.id]: { value, level_id, version_id: version.id } }, taps: {} };
      });
    seedMetrics([{ def } as TestMetric], log);
    const s = shownOf(def, TODAY)!;
    for (const [range, at] of [
      ['month', '2026-05-01'],
      ['month', '2026-11-01'],
      ['month', ''],
      ['3m', '2026-07-01'],
      ['3m', ''],
      ['6m', '2026-06-01'],
      ['year', ''],
      ['all', ''],
    ] as const) {
      const any = shownRange({ range, at, from: '', to: '' }, TODAY, START)!;
      const two = shownRange({ range: 'custom', at: '', from: any.from, to: any.to }, TODAY, START)!;
      const say = (r: typeof any) => {
        const { figure, rest, goal } = headlineOf(s, r, null);
        return [name, range, at, figure, rest, goal?.how, goal?.mark];
      };
      expect(say(two)).toEqual(say(any));
      compared++;
    }
  }
  expect(compared).toBeGreaterThan(400);
}, 60_000);

/** Whether each is the cell's number: the card writes its own with two decimals, and none from 1,000 on. */
const near = ({ n, figure }: MonthCell, ...others: number[]): (boolean | number)[] => {
  // What comes to a week is written with one decimal.
  const off = figure === 'week' || figure === 'daysAWeek' ? 0.051 : 0.0051;
  return others.map((x) => Math.abs(x - n!) <= (Math.abs(n!) < 1000 ? off : 0.5 + off) || x);
};

/** The number of a cell, from the words of the card. */
function onCard({ figure, n }: MonthCell, card: ReturnType<typeof headlineOf>): number {
  const words = card.figure + ' ' + card.rest;
  if (figure === 'average' || figure === 'month') return numberIn(words);
  if (figure === 'day' || figure === 'week') return numberIn(card.sub);
  if (figure === 'asked') return numberIn(card.goal!.how); // "6 of 13 days", whatever was done on others
  // A yes or no has them in its days done; the card of an amount says only how many of its times were in time.
  if (figure === 'times') return card.rest.startsWith('of ') ? numberIn(words) : n!;
  if (figure === 'slips')
    return numberIn(/slip/.test(words) && !/since/.test(words) ? words : card.goal!.how || card.sub);
  const [done, of] = words.match(/\d+/g)!.map(Number);
  if (of === undefined) return done! > 0 === n! > 0 ? n! : done!; // levels: only how many
  return figure === 'share' ? done! / of : Math.round((done! / of) * 70) / 10;
}

/** The number of a cell, from the place of its month on the main chart by month. */
function onChart({ figure, n, month }: MonthCell, chart: NonNullable<ReturnType<typeof mainSeries>>): number {
  if (figure === 'slips') return n!; // its capsules count the days without
  if (figure === 'asked' || figure === 'times') return n!; // and these every day it was done, asked for or not
  if (chart.kind !== 'amounts') {
    const { buckets, values } = chart.list[0]!;
    return values[buckets.findIndex((b) => b.key === month.key)]!.v!;
  }
  const { capsules, parts } = chart.amounts!;
  const at = capsules.findIndex((c) => c.first <= month.last && c.last >= month.first);
  const counted = capsules[at]!.counted;
  // A column of levels whose first one happened has its days too, in the empty part.
  const value = parts?.levels[0]!.tone === null ? capsules[at]!.value! - parts.days[at]![0]! : capsules[at]!.value;
  // Nothing logged, under a limit: the app says it was kept, with nothing to draw.
  if (!counted) return value ?? 0;
  if (figure === 'month') return value!;
  if (figure === 'day' || figure === 'share') return value! / counted;
  return Math.round((value! / counted) * 70) / 10; // by week, as the card rounds it
}
