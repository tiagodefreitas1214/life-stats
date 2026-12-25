// The Stats cards' pieces, By weekday and the two tables, on the Stats test log.
import { beforeEach, expect, test } from 'vitest';
import { bucketsOf, dayValues, shownOf, startIn, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { ANGER_FACES, defOf, logged, seedStore, wordlessLevels } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { deltaOf, sparkOf, splitMain } from './cards';
import { statsLog } from './fixtures';
import { previousRange, shownRange } from './range';
import { loggedCell, monthCell } from './tables';
import { weekdays } from './weekdays';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;

const THIS_WEEK = shownRange({ range: 'week', at: '', from: '', to: '' }, TODAY, '2026-11-01')!;

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

test('a card’s figure, its change against the period before, and its small trend', () => {
  expect(splitMain(shown('gym'), '12 of 31 days')).toEqual(['12', 'of 31 days']);
  expect(splitMain(shown('screen'), '3 h 45 min')).toEqual(['3 h 45 min', '']);
  const sleep = shown('sleep');
  const s = statOf(sleep, '2026-12-07', TODAY);
  expect(deltaOf(sleep, s, previousRange(THIS_WEEK, TODAY))).toEqual({
    text: '+0.5 h',
    icon: 'trending-up',
    against: ' vs the same days last week',
  });
  expect(deltaOf(sleep, s, null)).toBeNull();
  expect(sparkOf(shown('gym'), '2026-12-07', TODAY, 'day')).toEqual({
    kind: 'dots',
    points: [
      { v: 1, tip: '7 Dec: done' },
      { v: undefined, tip: '8 Dec: not logged' },
    ],
  });
  expect(sparkOf(shown('anger'), '2026-12-06', '2026-12-07', 'day')?.points).toEqual([
    { v: 0, tip: '6 Dec: None' },
    { v: 1, tip: '7 Dec: Moderate' },
  ]);
  expect(sparkOf(shown('happy'), '2026-11-02', '2026-12-07', 'week')?.kind).toBe('line');
  expect(sparkOf(shown('coffee'), '2026-11-02', '2026-12-07', 'week')?.kind).toBe('cols');
  expect(sparkOf(shown('screen'), '2026-11-02', '2026-12-07', 'week')).toBeNull();
});

test('by weekday: the share of days done, shaded within the row, and the weekday that stands out', () => {
  const w = weekdays('2026-11-02', '2026-12-07')!;
  const gym = w.groups.flatMap((g) => g.rows).find((r) => r.s.key === metricId('gym'))!;
  expect(gym.cells.map((c) => c.text)).toEqual(['100%', '0%', '0%', '100%', '0%', '0%', '0%']);
  expect(gym.cells[0]).toMatchObject({ shade: 1, title: 'Gym on Mondays: 100% on average over 6 days' });
  expect(gym.cells[1]?.shade).toBe(0);
  expect(w.notes.find((n) => n.s.key === metricId('gym'))?.text).toBe(
    'has been most common on Mondays so far: 100% against 31% overall (6 Mondays).',
  );
  expect(w.hint).toBe(
    "Darker cells are that metric's higher weekdays; yes/no habits show the share of days done. Click a name to chart it.",
  );
  expect(weekdays(TODAY, TODAY)).toBeNull();
});

test('the chart’s weeks run Monday to Sunday, and By weekday counts each day under its own', () => {
  const keys = (from: string, to: string) => bucketsOf(from, to, 'week').map((b) => b.key);
  expect(keys('2026-12-05', TODAY)).toEqual(['2026-11-30', '2026-12-07']); // Sat, Sun | Mon, Tue
  const w = weekdays('2026-11-02', '2026-12-07')!;
  const gym = w.groups.flatMap((g) => g.rows).find((r) => r.s.key === metricId('gym'))!;
  expect(gym.cells[0]?.title).toBe('Gym on Mondays: 100% on average over 6 days');
});

test('a month cell: not tracked yet, or the month’s value with how its goal did in the weeks it touches', () => {
  const [oct, nov] = bucketsOf('2026-10-01', '2026-11-30', 'month');
  const cell = (key: string, b = nov!) => {
    const s = shown(key);
    const start = startIn(s.def, '2026-10-01', '2026-11-30');
    return monthCell(s, b, start ? dayValues(s, start, '2026-11-30') : null);
  };
  expect(cell('screen', oct)).toEqual({
    kind: 'notyet',
    title: 'Screen time was not tracked yet in October 2026',
  });
  // Mondays and Thursdays: 2 days in each full week, the goal; 1 November, a Sunday, was left unanswered.
  expect(cell('gym')).toEqual({
    kind: 'value',
    status: 'ok',
    text: '2.2',
    title:
      'Gym, November 2026: 2.2 days / week · 9 of 8 days · goal met in 5 of 5 weeks · ideal in 0 · 1 day never answered · 29 of 30 days counted',
  });
});

test('a day in Everything logged: ✓ for yes, the level’s name, the number; – for no and a default, · for blank', () => {
  expect(loggedCell(shown('gym'), '2026-12-07')).toEqual({ cls: 'yes', text: '✓' });
  expect(loggedCell(shown('gym'), '2026-12-06')).toEqual({ cls: 'none', text: '–' });
  expect(loggedCell(shown('gym'), TODAY)).toEqual({ cls: 'none', text: '·' });
  expect(loggedCell(shown('coffee'), '2026-11-01')).toEqual({ cls: 'none', text: '–' }); // its default 0
  expect(loggedCell(shown('anger'), '2026-12-07')).toEqual({ cls: 'yes', text: 'Moderate', name: true }); // the user's
  expect(loggedCell(shown('anger'), '2026-12-06')).toEqual({ cls: 'none', text: '–' });
  expect(loggedCell(shown('screen'), '2026-12-07')).toEqual({ cls: 'none', text: '·' });
  expect(loggedCell(shown('sleep'), '2026-12-07')).toEqual({ cls: '', text: '8' });
  seedStore({ log: [logged('2026-12-07', { screen: 3.75 })] });
  expect(loggedCell(shown('screen'), '2026-12-07')).toEqual({ cls: '', text: '3:45' });
});

test('a level named only with an emoji: the card’s count and the table say it as it is', () => {
  seedStore({ ...statsLog(), define: (rows) => wordlessLevels(rows, 'anger', ANGER_FACES) });
  expect(loggedCell(shown('anger'), '2026-12-07')).toEqual({ cls: 'yes', text: '😠', name: true });
  // The Stats card's count of each level: "2 🙂 · 1 😠 · 0 🤬".
  expect(statOf(shown('anger'), '2026-11-02', '2026-12-07').sub).toMatch(/^\d+ 🙂 · \d+ 😠 · \d+ 🤬$/);
});
