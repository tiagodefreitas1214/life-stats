// @vitest-environment jsdom
// The main chart as the user meets it: a line, capsules or a calendar, what a place says, the way from a day to the Log,
// the table, and the profile at the limits of what the app allows.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFS } from '../data';
import { setLanguage } from '../i18n';
import { getDayState, loadDay, setDayUi } from '../log/session';
import { registerNav } from '../nav';
import type { Day } from '../model/types';
import type { Gran } from '../stats';
import { fakeToday } from '../testing/clock';
import { extremes } from '../testing/extremes';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { statsLog } from './fixtures';
import { chartedOver, MainChart } from './MainChart';
import { shownRange, type NamedRange, type RangeShown } from './range';

const TODAY = '2026-12-08'; // a Tuesday
const START = '2026-11-01';
const showView = vi.fn();
const onMonth = vi.fn();

beforeEach(() => {
  fakeToday(TODAY);
  vi.clearAllMocks();
  seedStore(statsLog());
  registerNav({ showView, saveHash: vi.fn() });
});

const rangeOf = (range: NamedRange, at: Day | '' = '', start: Day = START): RangeShown =>
  shownRange({ range, at, from: '', to: '' }, TODAY, start)!;

function draw(key: string, range: RangeShown, { gran = null, beside }: { gran?: Gran | null; beside?: string } = {}) {
  const charted = chartedOver(range, defOf(key), beside ? defOf(beside) : null, gran, 'wide');
  return render(<MainChart range={range} charted={charted} prev={null} onMonth={onMonth} foot={<p>foot</p>} />);
}
const chart = () => screen.getByRole('slider');
const label = () => document.querySelector<HTMLElement>('.reading-label')!;
/** Walks to the place `back` before the last one. */
const walk = (back: number) => {
  for (let i = 0; i <= back; i++) fireEvent.keyDown(chart(), { key: 'ArrowLeft' });
};

test('an average is a line, with the days behind it, and its goal; reading a day says all of it', () => {
  draw('sleep', rangeOf('month', '2026-11-01'));
  expect(document.querySelector('svg .curve')).not.toBeNull();
  expect([...document.querySelectorAll('.guide-words')].map((x) => x.textContent)).toEqual(['goal 8']);
  walk(0); // Monday 30 November
  expect(label().querySelector('.read-title')!.textContent).toBe('Monday 30 November');
  expect(label().textContent).toContain('7 h7-day average');
  expect(document.querySelectorAll('.cursor .on, .cursor .own')).toHaveLength(2);
  expect(chart().getAttribute('aria-valuetext')).toContain('Monday 30 November. 7 h');
});

test('a yes or no by day is a calendar, by week in capsules; the week’s result is its own', () => {
  draw('gym', rangeOf('month', '2026-11-01'));
  expect(document.querySelector('.daycal')).not.toBeNull();
  expect(document.querySelectorAll('.daycal-row:not(.daycal-head)')).toHaveLength(6);
  expect(within(document.querySelectorAll<HTMLElement>('.daycal-row')[2]!).getByText('2 days')).toBeTruthy();
  expect(document.querySelectorAll('.daycal .s-ok, .daycal .s-good').length).toBeGreaterThan(3);
  // Up a row is a week before.
  fireEvent.keyDown(chart(), { key: 'End' });
  const day = () => label().querySelector('.read-title')!.textContent;
  const last = day();
  fireEvent.keyDown(chart(), { key: 'ArrowUp' });
  expect([last, day()]).toEqual(['Sunday 6 December', 'Sunday 29 November']);
  cleanup();
  draw('gym', rangeOf('month', '2026-11-01'), { gran: 'week' });
  expect(document.querySelector('.daycal')).toBeNull();
  expect(document.querySelectorAll('.am-capsule')).toHaveLength(5); // the one 1 November is in has nothing
  expect([...document.querySelectorAll('.guide-words')].map((x) => x.textContent)).toContain('goal 2 days a week');
  walk(1);
  expect(label().textContent).toMatch(/^4th week of November · 23 – 29 Nov2 daysGoal met/);
  expect(screen.queryByRole('button', { name: 'Open in the Log' })).toBeNull(); // a week isn't a day to open
});

test('an amount over a month: “So far” over each day, read at once, and what each week comes to', () => {
  draw('coffee', rangeOf('month'));
  const titles = [...document.querySelectorAll('.am-head b')].map((x) => x.textContent);
  expect(titles).toEqual(['So far', 'Each day']);
  expect(document.querySelectorAll('.am-capsule')).toHaveLength(7); // 1 to 7 December: today is still blank
  walk(1); // Monday 7
  expect(label().textContent).toMatch(/^Monday 7 December2 cups14 of 70 cups so far/);
  expect(document.querySelectorAll('.am-main [data-pointed]')).toHaveLength(2); // its capsule, and the total by then
  // The week of 30 November is said whole, with the Monday that isn't in the chart.
  expect(document.querySelector('.am-totals > [data-cut="start"]')!.textContent).toContain('14 cups');
  // Today has nothing yet: it can be read all the same, to be answered.
  fireEvent.keyDown(chart(), { key: 'End' });
  expect(label().textContent).toMatch(/^Today|^Tuesday 8 December/);
  expect(within(label()).getByRole('button', { name: 'Open in the Log' })).toBeTruthy();
  expect(chart().getAttribute('aria-valuemax')).toBe('8'); // not the days to come
});

test('a week and three months of an amount are one picture, and its table says the same capsules', () => {
  draw('coffee', rangeOf('week', '2026-11-30'));
  expect([...document.querySelectorAll('.am-head b')].map((x) => x.textContent)).toEqual(['Each day']);
  expect([...document.querySelectorAll('.am-value')].map((x) => x.textContent)).toEqual(Array(7).fill('2'));
  cleanup();
  draw('coffee', rangeOf('3m'));
  expect([...document.querySelectorAll('.am-head b')].map((x) => x.textContent)).toEqual(['Each week']);
  const details = document.querySelector<HTMLDetailsElement>('#chart-table')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  const rows = [...details.querySelectorAll('tbody tr')].map((r) => r.textContent);
  expect(rows.slice(0, 2)).toEqual([
    '2nd week of December7 – 13 Dec2 cupsIn progress',
    '1st week of December30 Nov – 6 Dec14 cupsGoal met',
  ]);
});

test('over a month the table has the total up to each day', () => {
  draw('coffee', rangeOf('month', '2026-11-01'));
  const details = document.querySelector<HTMLDetailsElement>('#chart-table')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  expect([...details.querySelectorAll('thead th')].map((x) => x.textContent)).toEqual([
    'Day',
    'Coffee',
    'So far',
    'Edit',
  ]);
  const last = [...details.querySelectorAll('tbody tr')][0]!;
  expect([...last.querySelectorAll('th, td')].slice(0, 3).map((x) => x.textContent)).toEqual([
    'Monday 30 November',
    '2 cups',
    '58 cups',
  ]);
});

test('from a day read to that day on the Log, by its button and with Enter', async () => {
  setDayUi({ confirm: () => true, present: (apply) => apply() });
  loadDay(TODAY);
  draw('sleep', rangeOf('week', '2026-11-30'));
  walk(3); // Sunday, Saturday, Friday, Thursday
  fireEvent.click(within(label()).getByRole('button', { name: 'Open in the Log' }));
  expect(showView).toHaveBeenCalledWith('today', undefined);
  await waitFor(() => expect(getDayState().day).toBe('2026-12-03'));
  fireEvent.keyDown(chart(), { key: 'ArrowRight' });
  fireEvent.keyDown(chart(), { key: 'Enter' });
  await waitFor(() => expect(getDayState().day).toBe('2026-12-04'));
});

test('two metrics are read together, each by its name', () => {
  draw('sleep', rangeOf('month', '2026-11-01'), { beside: 'coffee' });
  walk(0);
  const names = [...label().querySelectorAll('.read-name')].map((x) => x.textContent);
  expect(names).toEqual(['Sleep', 'Coffee']);
  expect(document.querySelectorAll('.cursor .on')).toHaveLength(2);
  expect(document.querySelector('.cursor .own')).toBeNull();
});

test('the table has a row per day, newest first, each with the way to change it', async () => {
  setDayUi({ confirm: () => true, present: (apply) => apply() });
  loadDay(TODAY);
  draw('gym', rangeOf('week', '2026-11-30'));
  const details = document.querySelector<HTMLDetailsElement>('#chart-table')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  const rows = [...details.querySelectorAll('tbody tr')];
  expect(rows.map((r) => r.querySelector('th')!.textContent)).toEqual([
    'Sunday 6 December',
    'Saturday 5 December',
    'Friday 4 December',
    'Thursday 3 December',
    'Wednesday 2 December',
    'Tuesday 1 December',
    'Monday 30 November',
  ]);
  expect(rows[3]!.querySelector('td')!.textContent).toBe('Done');
  fireEvent.click(within(details).getByRole('button', { name: 'Thursday 3 December: edit it in the Log' }));
  await waitFor(() => expect(getDayState().day).toBe('2026-12-03'));
});

test('nothing to draw is one line, with no chart, legend or table; what comes under the chart stays', () => {
  seedStore({ ...statsLog([]) });
  draw('sleep', rangeOf('month'));
  expect(screen.getByText('Nothing logged for Sleep in this range yet.')).toBeTruthy();
  expect(document.querySelector('[role=slider], .legend, #chart-table')).toBeNull();
  expect(screen.getByText('foot')).toBeTruthy();
});

test('a goal by month: each month under the chart with its value and its sign, the running one so far', () => {
  const m = new TestMetric({ name: 'Steps', summary: 'average' });
  const v = m.version('2026-10-01', { decimals: 0 });
  m.goal('2026-10-01', { measure: 'average', period: 'month', target: 100 });
  const value = (d: string) => (d < '2026-11-01' ? 50 : 200);
  seedMetrics(
    [m],
    listDays('2026-10-01', TODAY).map((d) => loggedOn(d, [m, typed(v, value(d))])),
  );
  const range = rangeOf('3m', '', '2026-10-01');
  const charted = chartedOver(range, DEFS!.metrics[0]!, null, null, 'wide');
  render(<MainChart range={range} charted={charted} prev={null} onMonth={vi.fn()} />);
  const under = [...document.querySelectorAll('.chart-months > div')].map((x) => x.textContent);
  expect(under).toEqual(['October50', 'November200', 'Dec so far200']);
  expect(document.querySelectorAll('.chart-months .sign')).toHaveLength(2);
  expect(document.querySelectorAll('.monthbar')).toHaveLength(3);
});

// ------------------------------------------------------------ a year

describe('a year', () => {
  const heads = () => [...document.querySelectorAll<HTMLElement>('.monthblock-head')];

  test('of a yes or no is twelve small months: a name opens its month, and a month with no day is only its name', () => {
    draw('gym', rangeOf('year'));
    expect(
      heads()
        .map((x) => x.querySelector('.is-full')!.textContent)
        .join(' '),
    ).toBe('January February March April May June July August September October November December');
    expect(heads().map((x) => x.textContent!.match(/\d+/)?.[0] ?? '')).toEqual([
      ...Array<string>(10).fill(''),
      '9',
      '2',
    ]);
    const buttons = screen.getAllByRole('button', { name: /2026/ });
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'November 2026: 9 days, Goal met',
      'December 2026: 2 days, Goal met',
    ]);
    // Its days are read as in a month, and nothing in it is inside the slider.
    expect(chart().querySelector('button')).toBeNull();
    fireEvent.keyDown(chart(), { key: 'End' });
    expect(label().querySelector('.read-title')!.textContent).toBe('Tuesday 8 December');
    fireEvent.click(buttons[0]!);
    expect(onMonth).toHaveBeenCalledExactlyOnceWith(defOf('gym'), '2026-11-01');
  });

  test('a goal by month is said beside each month, to a screen reader too', () => {
    const m = new TestMetric({ name: 'Read' });
    const v = m.version('2026-10-01', { type: 'bool' });
    m.goal('2026-10-01', { target: 1, days_count: 20, days_limit: 'at_least', period: 'month' });
    seedMetrics([m], listDays('2026-10-01', TODAY).map((d) => loggedOn(d, [m, typed(v, d < '2026-11-01' ? 1 : 0)]))); // prettier-ignore
    const charted = chartedOver(rangeOf('year', '', '2026-10-01'), DEFS!.metrics[0]!, null, null, 'wide');
    render(<MainChart range={rangeOf('year', '', '2026-10-01')} charted={charted} prev={null} onMonth={onMonth} />);
    expect(screen.getAllByRole('button', { name: /2026/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      'October 2026: 31 days, Goal met',
      'November 2026: 0 days, Far below the goal',
      'December 2026: 0 days',
    ]);
  });

  test('of an average is January to December, and a goal by month is under the months it has', () => {
    const m = new TestMetric({ name: 'Weight', summary: 'average' });
    const v = m.version('2025-12-10', { unit: 'kg' });
    m.goal('2025-12-10', { measure: 'average', period: 'month', target: 70 });
    seedMetrics([m], listDays('2025-12-10', TODAY).map((d) => loggedOn(d, [m, typed(v, 72)]))); // prettier-ignore
    const range = rangeOf('year', '', '2025-12-10');
    const charted = chartedOver(range, DEFS!.metrics[0]!, null, null, 'wide');
    render(<MainChart range={range} charted={charted} prev={null} onMonth={onMonth} />);
    const names = [...document.querySelectorAll('svg text')].map((x) => x.textContent);
    expect(names.filter((x) => /^(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)$/.test(x!))).toHaveLength(12);
    // Never the December before, whose last days are in the year's first week.
    expect(document.querySelectorAll('.chart-months[data-year] > div')).toHaveLength(12);
    expect(document.querySelectorAll('.monthbar')).toHaveLength(12);
  });
});

test('alone, the line has an edge that keeps it clear of what is behind it; two together glow instead', () => {
  const kinds = () => ['.edge', '.glow'].map((x) => document.querySelector('svg ' + x) !== null);
  draw('sleep', rangeOf('month', '2026-11-01'));
  expect(kinds()).toEqual([true, false]);
  // The whole of the line, what is below the goal too.
  const [edge, curve] = ['.edge', '.edge ~ g'].map((x) => document.querySelector(`svg ${x} .curve`)!.getAttribute('d'));
  expect(edge).toBe(curve);
  cleanup();
  draw('sleep', rangeOf('month', '2026-11-01'), { beside: 'gym' });
  expect(kinds()).toEqual([false, true]);
});

// ------------------------------------------------------------ at the limits of what the app allows

describe('the extremes', () => {
  const all = extremes(TODAY, 60);
  const start = '2026-10-09';
  beforeEach(() => {
    const days = listDays(start, TODAY).map((day) =>
      loggedOn(
        day,
        ...all.flatMap(({ m, log }): Parameters<typeof loggedOn>[1][] => {
          const entry = log.get(day);
          const value = entry && 'value' in entry ? entry.value : null;
          return value ? [[m, value]] : [];
        }),
      ),
    );
    seedMetrics(
      all.map((x) => x.m),
      days,
    );
  });

  const NOT_A_NUMBER = /NaN|Infinity|undefined|null|\[object/;

  for (const lang of ['en', 'es'] as const)
    test(`every one is drawn and read, by day, week and month, in ${lang}`, () => {
      setLanguage(lang);
      try {
        for (const def of DEFS!.metrics)
          for (const [name, gran] of [
            ['month', 'day'],
            ['year', null],
            ['3m', 'day'],
            ['3m', 'week'],
            ['3m', 'month'],
          ] as const) {
            const range = rangeOf(name, '', start);
            const charted = chartedOver(range, def, null, gran, 'phone');
            const { container } = render(<MainChart range={range} charted={charted} prev={null} onMonth={vi.fn()} />);
            const slider = container.querySelector('[role="slider"]');
            const where = def.metric.name + ' ' + name + ' ' + gran;
            expect([where, !!slider]).toEqual([where, true]);
            for (const key of ['End', 'Home']) fireEvent.keyDown(slider!, { key });
            expect(container.querySelector('.reading-label')!.textContent!.length).toBeGreaterThan(5);
            const drawn = [...container.querySelectorAll('svg [d], svg [x], svg [cx]')].flatMap((e) =>
              ['d', 'x', 'y', 'cx', 'cy', 'width', 'height', 'x1', 'y1'].map((a) => e.getAttribute(a) ?? ''),
            );
            expect([where, drawn.filter((d) => NOT_A_NUMBER.test(d))]).toEqual([where, []]);
            expect(container.textContent).not.toMatch(NOT_A_NUMBER);
            cleanup();
          }
      } finally {
        setLanguage('en');
      }
    });
});
