// How a card says a goal over a range (ADR 0022): a month or longer by its total, with its words; a week close up; a
// range inside one period still running by its progress, missed as soon as that is certain; and the goals that don't add
// up, amber at most. The rule itself: metrics/total.test.ts.
import { beforeEach, describe, expect, test } from 'vitest';
import { DEFS } from './data';
import { setLanguage } from './i18n';
import type { MetricVersionRow } from './model/types';
import { goalSummary, shownOf, statOf, statusIcon, statusWord, type GoalSummary } from './stats';
import { fakeToday } from './testing/clock';
import { seedMetrics } from './testing/fixtures';
import { loggedOn, TestMetric, typed } from './testing/metric';
import { addDays, listDays } from './util';

const START = '2026-01-01';
type Goal = Parameters<TestMetric['goal']>[1];

/** A metric with one goal and these amounts by day, in the store, and how its goal did over [from, to]. */
function goalOver(v: Partial<MetricVersionRow>, g: Goal, log: Record<string, number>, from: string, to: string) {
  const m = new TestMetric({ summary: g?.measure === 'total' ? 'total' : 'average' });
  const version = m.version(START, v);
  m.goal(START, g);
  seedMetrics(
    [m],
    Object.entries(log).map(([d, n]) => loggedOn(d, [m, typed(version, n)])),
  );
  return goalSummary(shownOf(m.def, to)!, from, to)!;
}
const on = (days: readonly string[], n = 1) => Object.fromEntries(days.map((d) => [d, n]));
const said = (g: GoalSummary) => [g.text, statusWord(g.status, g.open, g.side)];

const GYM: Goal = { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' };
const NOV = ['2026-11-01', '2026-11-30'] as const;

beforeEach(() => fakeToday('2026-12-12')); // a Saturday, day 12

describe('a month by its total: its words, its sign and what it reached', () => {
  test('days a week: the total first, then the weeks', () => {
    // Two weeks of four, one of three and one of one: 12 days, and three of the weeks.
    const days = ['02', '03', '04', '05', '09', '10', '11', '12', '16', '17', '18', '23'].map((d) => '2026-11-' + d);
    const g = goalOver({ type: 'bool' }, GYM, on(days), ...NOV);
    expect(said(g)).toEqual(['12 of 12 days · goal met in 3 of 6 weeks', 'Goal met']);
    expect(g.reached).toEqual({ value: 12, asked: 12, ideal: null, limit: false, from: 0 });
    const below = goalOver({ type: 'bool' }, GYM, on(days.slice(0, 7)), ...NOV);
    expect(said(below)).toEqual(['7 of 12 days · goal met in 2 of 6 weeks', 'Below the goal']);
    const far = goalOver({ type: 'bool' }, GYM, on(days.slice(0, 6)), ...NOV);
    expect([far.status, statusWord(far.status), statusIcon(far.status, far.open, far.side)]).toEqual([
      'far',
      'Far below the goal',
      'chevrons-down',
    ]);
  });

  test('a limit says what it allows, and that it was passed', () => {
    const limit: Goal = { direction: 'at_most', measure: 'total', period: 'week', target: 7 };
    const cups = (n: number) => goalOver({ unit: 'cups' }, limit, on(listDays(...NOV).slice(0, n), 2), ...NOV);
    expect(said(cups(17))[0]).toBe('34 cups, at most 35 cups · goal met in 4 of 6 weeks');
    expect(said(cups(20))[1]).toBe('Past the limit');
    expect(said(cups(30))[1]).toBe('Far past the limit');
  });

  test('an average says how many days it comes from', () => {
    const goal: Goal = { measure: 'average', period: 'week', target: 7.5 };
    const g = goalOver({ unit: 'h' }, goal, on(listDays('2026-11-02', '2026-11-22'), 7), ...NOV);
    expect(said(g)).toEqual(['Average 7 h over 21 days · goal met in 0 of 3 weeks', 'Below the goal']);
  });

  test('the days of a yes or no asked for each day are said once, and the ones never answered', () => {
    const g = goalOver({ type: 'bool', required: 1 }, { target: 1 }, on(listDays('2026-11-01', '2026-11-28')), ...NOV);
    expect(said(g)).toEqual(['28 of 28 days · 2 days never answered', 'Goal met']);
  });

  test('a goal by month, over several months, adds up the whole ones', () => {
    const goal: Goal = { measure: 'total', period: 'month', target: 50 };
    const log = { '2026-10-05': 60, '2026-11-05': 45, '2026-12-05': 20 };
    const g = goalOver({ unit: 'km' }, goal, log, '2026-10-01', '2026-12-12');
    expect(said(g)).toEqual(['105 of 100 km in 2 whole months · goal met in 1 of 2 months', 'Goal met']);
  });

  test('the month still running says “so far”, and is not judged yet until a week was missed', () => {
    // 11 finished days ask for one week, and 1 to 5 December has two of the days of a week that was met. This week
    // can't be met any more, but it isn't over.
    const g = goalOver(
      { type: 'bool' },
      GYM,
      on(['2026-11-30', '2026-12-04', '2026-12-05']),
      '2026-12-01',
      '2026-12-12',
    );
    expect(said(g)).toEqual(['2 of 3 days so far · goal met in 1 of 2 weeks · not judged yet', 'In progress']);
    const missed = goalOver({ type: 'bool' }, GYM, on(['2026-12-04', '2026-12-05']), '2026-12-01', '2026-12-12');
    expect(said(missed)).toEqual(['2 of 3 days so far · goal met in 0 of 2 weeks', 'Below the goal']);
  });

  test('in Spanish', () => {
    setLanguage('es');
    const g = goalOver({ type: 'bool' }, GYM, on(['2026-11-03']), ...NOV);
    expect(said(g)).toEqual(['1 de 12 días · objetivo cumplido 0 de 6 semanas', 'Muy por debajo del objetivo']);
  });
});

describe('inside one period still running: its progress, and missed only once that is certain', () => {
  test('at most 10 a month, with 15 on day 12, is over its limit now', () => {
    const goal: Goal = { direction: 'at_most', measure: 'total', period: 'month', target: 10 };
    const month = ['2026-12-01', '2026-12-12'] as const;
    const g = goalOver({ unit: 'cups' }, goal, { '2026-12-03': 15 }, ...month);
    expect([g.text, g.status, g.open]).toEqual(['15 cups so far, at most 10 cups', 'missed', false]);
    const under = goalOver({ unit: 'cups' }, goal, { '2026-12-03': 9 }, ...month);
    expect([under.text, under.status, under.open]).toEqual(['9 cups so far, at most 10 cups', 'neutral', true]);
  });

  /** The first day a month or a week says it was missed, with nothing done and `n` days asked for. */
  const firstMissed = (n: number, period: 'week' | 'month' | 'year', from: string, to: string) => {
    for (const day of listDays(from, to)) {
      fakeToday(day);
      const g = goalOver({ type: 'bool' }, { ...GYM, days_count: n, period }, on([]), from, day);
      if (g.status === 'missed') return day;
      expect([day, g.status, g.open]).toEqual([day, 'neutral', true]);
    }
    return null;
  };

  test('a number of days by week, month and year is missed on the day too few are left', () => {
    // Three days asked for, a No until each day is over: on Saturday only Saturday and Sunday are left.
    expect(firstMissed(3, 'week', '2026-12-07', '2026-12-13')).toBe('2026-12-12');
    expect(firstMissed(10, 'month', '2026-12-01', '2026-12-31')).toBe('2026-12-23');
    // A month of the year still running shows the year's progress, and never judges the month by it.
    fakeToday('2026-12-12');
    const year = { ...GYM, days_count: 100, period: 'year' as const };
    const g = goalOver({ type: 'bool' }, year, on(listDays('2026-12-01', '2026-12-06')), '2026-12-01', '2026-12-12');
    expect([g.text, g.status]).toEqual(['6 of 100 days so far', 'missed']); // 26 days are left at most
    const early = goalOver({ type: 'bool' }, { ...year, days_count: 20 }, on([]), '2026-11-01', '2026-11-30');
    expect([early.text, early.status, early.open]).toEqual(['0 of 20 days so far', 'neutral', true]);
  });
});

describe('two picked dates (ADR 0024)', () => {
  const picked = (v: Partial<MetricVersionRow>, g: Goal, log: Record<string, number>, from: string, to: string) => {
    goalOver(v, g, log, from, to);
    return goalSummary(shownOf(DEFS!.metrics[0]!, to)!, from, to, true)!;
  };
  const STUDY: Goal = { measure: 'total', period: 'week', target: 5, ideal: 8 };

  const EIGHTEEN = ['2026-11-02', '2026-11-19'] as const; // a Monday to a Thursday
  const gym = (log: string[], from: string, to: string, g: Goal = GYM) =>
    picked({ type: 'bool' }, g, on(log), from, to);

  test('they say what they add up to, of what so many days are asked for, and the ideal for them', () => {
    const study = (n: number) => picked({ unit: 'h' }, STUDY, on(listDays(...EIGHTEEN), n), ...EIGHTEEN);
    expect(said(study(1.3))).toEqual(['23.4 of 12.9 h · ideal 20.6 h', 'Ideal']);
    expect(said(study(0.5))).toEqual(['9 of 12.9 h · ideal 20.6 h', 'Below the goal']);
    expect(said(gym(['2026-11-03', '2026-11-04'], ...EIGHTEEN))).toEqual(['2 of 8 days', 'Far below the goal']);
    expect(gym([], ...EIGHTEEN, { ...GYM, ideal: 5 }).text).toBe('0 of 8 days · ideal 13 days');
    // An average doesn't change with the days, so it is as in any range.
    const water: Goal = { measure: 'average', period: 'week', target: 2 };
    const litres = picked({ unit: 'L' }, water, on(listDays(...EIGHTEEN), 2.5), ...EIGHTEEN);
    expect(litres.text).toBe('Average 2.5 L over 18 days · goal met in 3 of 3 weeks');
  });

  test('when a rule decides and not the sum, they say which', () => {
    // From a Friday to a Thursday: three days each week, most of the first and the last outside the dates.
    const [from, to] = ['2026-11-06', '2026-11-19'];
    const first = ['2026-11-02', '2026-11-03', '2026-11-04'];
    const others = ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-20', '2026-11-21', '2026-11-22'];
    const every = gym([...first, ...others], from, to);
    expect(said(every)).toEqual(['3 of 6 days · every week was met', 'Goal met']);
    expect(gym([...first, ...others], from, to, { ...GYM, ideal: 3 }).text).toBe(
      '3 of 6 days · ideal 6 days · every week reached the ideal',
    );
    // The last week still runs: it can't be missed yet, and none that is over was.
    const running = gym(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-04', '2026-12-12');
    expect(said(running)).toEqual(['0 of 3 days so far · no week was missed · not judged yet', 'In progress']);
    // With no week to say it of, only that it isn't judged.
    expect(gym([], '2026-12-07', '2026-12-12').text).not.toContain('no week');
    setLanguage('es');
    expect(gym([...first, ...others], from, to).text).toBe('3 de 6 días · cumplido todas las semanas');
    expect(gym(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-04', '2026-12-12').text).toBe(
      '0 de 3 días por ahora · ninguna semana sin cumplir · aún sin valorar',
    );
  });

  test('so few days that no number is asked: the goal’s own periods decide, and are what is said', () => {
    const once: Goal = { ...GYM, days_count: 1, period: 'month' };
    const [from, to] = ['2026-10-27', '2026-11-05']; // 5 of 31 days and 5 of 30: a third of a day
    expect(said(gym(['2026-10-04', '2026-11-20'], from, to, once))).toEqual(['Goal met in 2 of 2 months', 'Goal met']);
    expect(said(gym(['2026-10-04'], from, to, once))).toEqual(['Goal met in 1 of 1 month', 'Goal met']);
    expect(gym([], from, to, once).text).toBe('Not judged');
  });

  test('inside a month still running, its own days, and up to today “so far”', () => {
    const monthly: Goal = { measure: 'total', period: 'month', target: 31 };
    const log = on(['2026-12-01', '2026-12-04'], 9);
    const own = picked({ unit: 'h' }, monthly, log, '2026-12-03', '2026-12-10');
    expect([own.text, own.open]).toEqual(['9 of 8 h', false]);
    const running = picked({ unit: 'h' }, monthly, log, '2026-12-02', '2026-12-12');
    expect([running.text, running.open]).toEqual(['9 of 10 h so far · not judged yet', true]);
  });

  test('up to a week, and for a goal that doesn’t add up, it is as in any other range', () => {
    const same = (g: Goal, from: string, to: string, log: Record<string, number>) => {
      const any = goalOver({ unit: 'kg' }, g, log, from, to);
      expect(picked({ unit: 'kg' }, g, log, from, to)).toEqual({ ...any, goal: expect.anything(), version: expect.anything(), period: any.period && expect.anything() }); // prettier-ignore
    };
    const log = on(listDays('2026-11-01', '2026-11-20'), 72);
    same(STUDY, '2026-11-09', '2026-11-15', log);
    same({ direction: 'between', target: 70, target_high: 75 }, '2026-11-02', '2026-11-19', log);
  });
});

describe('close up, and the goals that don’t add up', () => {
  test('one week alone is reached or not, as the Log says it; two of three weeks met are the goal met', () => {
    const week = goalOver({ type: 'bool' }, GYM, on(['2026-11-24']), '2026-11-23', '2026-11-29');
    expect(said(week)).toEqual(['Goal met in 0 of 1 week', 'Not reached']);
    expect(statusIcon(week.status, week.open, week.side)).toBe('minus');
    const days = ['02', '03', '04', '09', '10', '11'].map((d) => '2026-11-' + d);
    const weeks = goalOver({ type: 'bool' }, GYM, on(days), '2026-11-02', '2026-11-22');
    expect(said(weeks)).toEqual(['Goal met in 2 of 3 weeks', 'Goal met']);
    const one = goalOver({ type: 'bool' }, GYM, on(days.slice(0, 3)), '2026-11-02', '2026-11-22');
    expect(said(one)).toEqual(['Goal met in 1 of 3 weeks', 'Below the goal']);
  });

  test('“stay between” and “every N days” count their times, and are amber at most', () => {
    const between: Goal = { direction: 'between', target: 70, target_high: 75 };
    const weight = goalOver({ unit: 'kg' }, between, on(listDays(...NOV), 90), ...NOV);
    expect([weight.status, statusWord(weight.status, false, weight.side)]).toEqual(['low', 'Goal not met']);
    const everyTwo: Goal = { target: 1, every_days: 2 };
    const plants = goalOver({ type: 'bool' }, everyTwo, on(['2026-11-01', '2026-11-20']), ...NOV);
    expect([plants.text, plants.status]).toEqual(['Goal met 1 of 3 times', 'low']);
    expect(plants.total).toBeNull();
  });

  test('with nothing missed, it isn’t below: the days nobody answered decide nothing', () => {
    const between: Goal = { direction: 'between', target: 70, target_high: 75 };
    const log = on(['2026-11-10'], 72);
    const g = goalOver({ unit: 'kg', required: 1 }, between, log, ...NOV);
    expect(said(g)).toEqual(['Goal met on 1 of 30 days · not judged', 'Logged']);
  });

  test('a metric with nothing logged has no result', () => {
    const m = new TestMetric();
    m.version(START, { unit: 'h' });
    m.goal(START, { measure: 'average', period: 'week', target: 7 });
    seedMetrics([m], []);
    const stat = statOf(shownOf(m.def, NOV[1])!, ...NOV);
    expect([stat.status, stat.goal?.text]).toEqual(['empty', 'Not judged']);
    expect(addDays(NOV[0], 29)).toBe(NOV[1]);
  });
});
