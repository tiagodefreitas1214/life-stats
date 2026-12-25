// @vitest-environment jsdom
// The last two parts of Stats as the user meets them: a range of their own; By weekday on the metric with the clearest
// habit, a bar pressed and let go, a habit shown in the bars, chance and average, every metric in a grid; and what it
// says with too few days. What is in each is weekdays.test.ts; how it looks and fits, e2e/weekdays.spec.ts.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { Patterns } from './Patterns';

const TODAY = '2026-12-20'; // a Sunday
const onChart = vi.fn<(def: MetricDef) => void>();
const onBoth = vi.fn<(metric: string, compare: string) => void>();
beforeEach(() => {
  fakeToday(TODAY);
  onChart.mockClear();
});

/** Study every Tuesday, Sleep longer on Sundays, Walk every other week, all from `start`; Old only in January. */
function seed(start: Day = '2026-01-05') {
  const of = (name: string, version: object, metric: object = {}) => {
    const m = new TestMetric({ name, ...metric });
    return { m, v: m.version(start, version) };
  };
  const study = of('Study', { type: 'bool' });
  const sleep = of('Sleep', { type: 'number', unit: 'h' }, { summary: 'average' });
  const walk = of('Walk', { type: 'bool' });
  const old = of('Old', { type: 'number', unit: 'km' }, { summary: 'average' });
  const log = listDays(start, TODAY).map((d, i) =>
    loggedOn(
      d,
      [study.m, typed(study.v, Number(i % 7 === 1))],
      [sleep.m, typed(sleep.v, i % 7 === 6 ? 9 : 7)],
      [walk.m, typed(walk.v, Math.floor(i / 7) % 2)],
      ...(d < '2026-02-01' ? [[old.m, typed(old.v, 5)] as [TestMetric, ReturnType<typeof typed>]] : []),
    ),
  );
  seedMetrics([study.m, sleep.m, walk.m, old.m], log);
  return { study: study.m, sleep: sleep.m, old: old.m };
}
const open = () => render(<Patterns version={1} today={TODAY} onChart={onChart} onBoth={onBoth} />);
const panel = () => document.getElementById('weekday-panel')!;
const say = () => document.getElementById('weekday-say')!.textContent;
const sure = () => document.getElementById('weekday-sure')!.textContent;
const bar = (day: string) => within(panel()).getByRole('button', { name: new RegExp('^' + day) });
const picked = () => within(panel()).getByRole<HTMLSelectElement>('combobox', { name: 'Metric' });
const list = () => within(panel().querySelector<HTMLElement>('.wd-list')!);
const choose = (name: string) => fireEvent.click(within(panel()).getByRole('radio', { name }));

test('it opens on all the days, on the metric with the clearest habit, and its weekday is the bright one', () => {
  seed();
  open();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'All' }).checked).toBe(true);
  expect(say()).toBe('You said yes to Study on 100% of Tuesdays, and on 0% of Mondays.');
  expect(sure()).toBe('A clear habit: more often on Tuesdays. 50 Tuesdays logged.');
  expect(panel().querySelectorAll('[data-bright]')).toHaveLength(1);
  expect(bar('Tuesdays').dataset.bright).toBe('true');
  expect(list().getByRole('heading', { name: 'Your clearest weekday habits' })).toBeTruthy();
  expect(
    list()
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['StudyMore often on Tuesdays100%', 'Sleepabove average: more often on Sundays100%']);
});

test('a bar pressed opens that weekday, with every metric on it; pressed again, the habits are back', () => {
  seed();
  open();
  fireEvent.click(bar('Mondays'));
  expect(bar('Mondays').getAttribute('aria-pressed')).toBe('true');
  expect(bar('Mondays').dataset.bright).toBe('true');
  expect(document.getElementById('weekday-day')!.textContent).toBe('Mondays: 0 of 50 days, 0%.');
  expect(list().getByRole('heading', { name: 'Your Mondays' })).toBeTruthy();
  const rows = list().getAllByRole('button');
  expect(rows.map((b) => b.textContent)).toEqual([
    'Study14 points less than usual0%',
    'Sleepabove average: 14 points less than usual0%',
    'WalkAs on any day50%',
    'Oldabove average: only 4 Mondays logged0%', // too few to compare: after the others
  ]);
  // One of them in the bars, on the same weekday.
  fireEvent.click(rows[2]!);
  expect(picked().selectedOptions[0]!.textContent).toBe('Walk');
  expect(sure()).toBe('The days are quite alike. 350 days logged.');
  expect(list().getByRole('heading', { name: 'Your Mondays' })).toBeTruthy();
  fireEvent.click(bar('Mondays'));
  expect(list().getByRole('heading', { name: 'Your clearest weekday habits' })).toBeTruthy();
});

test('chance or average: a habit pressed in the list shows its chance', () => {
  seed();
  open();
  choose('Average');
  fireEvent.change(picked(), { target: { value: [...picked().options].find((o) => o.text === 'Sleep')!.value } });
  expect(say()).toBe('Sleep is highest on Sundays, 9 h on average, and lowest on Mondays, 7 h.');
  expect(panel().textContent).toContain('your average on any day, 7.29 h. The bars start at 5.6 h, not at zero.');
  fireEvent.click(list().getByRole('button', { name: /^Study/ }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Chance' }).checked).toBe(true);
  expect(say()).toMatch(/^You said yes to Study on 100% of Tuesdays/);
});

test('every metric in a grid, by the same choice; a name shows it in the bars, and the chart is one press away', () => {
  const { sleep } = seed();
  open();
  expect(panel().querySelector('table')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Compare every metric' }));
  const row = () => within(within(panel()).getByRole('table')).getByRole('row', { name: /^Sleep/ });
  expect(row().textContent).toBe('Sleep0%0%0%0%0%0%100%');
  choose('Average');
  expect(row().textContent).toBe('Sleep7 h7 h7 h7 h7 h7 h9 h');
  expect(within(row()).getAllByRole('cell')[6]!.title).toBe('Sleep · Sundays: 9 h on average over 50 days');
  fireEvent.click(within(row()).getByRole('button', { name: 'Sleep' }));
  expect(say()).toMatch(/^Sleep is highest on Sundays/);
  fireEvent.click(screen.getByRole('button', { name: 'Show Sleep in the chart' }));
  expect(onChart).toHaveBeenCalledWith(sleep.def);
  fireEvent.click(screen.getByRole('button', { name: 'Hide the other metrics' }));
  expect(panel().querySelector('table')).toBeNull();
});

test('its range is its own; a metric with nothing in it says so and stays picked', () => {
  const { old } = seed();
  open();
  fireEvent.click(screen.getByRole('radio', { name: '3 months' }));
  expect(sure()).toBe('A clear habit: more often on Tuesdays. 11 Tuesdays logged.');
  fireEvent.change(picked(), { target: { value: old.metric.id } });
  expect(say()).toBe('Nothing logged for Old in this range.');
  expect(panel().querySelector('.wd-bars')).toBeNull();
  expect(list().getAllByRole('button')).toHaveLength(2);
  fireEvent.click(screen.getByRole('radio', { name: 'All' }));
  expect(say()).toMatch(/^Old is|^Old was/);
});

test('with no habit worth telling it says so plainly', () => {
  const m = new TestMetric({ name: 'Walk' });
  const v = m.version('2026-09-07', { type: 'bool' });
  seedMetrics(
    [m],
    listDays('2026-09-07', TODAY).map((d, i) => loggedOn(d, [m, typed(v, Math.floor(i / 7) % 2)])),
  );
  open();
  expect(list().queryAllByRole('button')).toEqual([]);
  expect(list().getByText(/^None yet\. In every metric the weekdays are too alike/)).toBeTruthy();
});

test('in the first days it is one line, and the range stays there to change', () => {
  seed('2026-12-15');
  open();
  expect(panel()).toBeNull();
  expect(screen.getByText('By weekday needs 1 more week.')).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
});
