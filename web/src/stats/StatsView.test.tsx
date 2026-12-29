// @vitest-environment jsdom
// The Stats tab as the user meets it: the range, the chart and its controls, the months and weekdays, the days with
// nothing logged (step 5.11b). StatCards.test.tsx covers the cards, and CorrelationsPanel.test.tsx the correlations.
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { loggedAtAll, putLogDay, setSkipped } from '../data';
import type { TimelineEvent } from '../repository/types';
import { setFillOpen, useFillOpen } from '../missing/panel';
import { registerNav } from '../nav';
import { fakeToday } from '../testing/clock';
import { dayIn, openCalendar, typeDate } from '../testing/dates';
import { defOf, logged, seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { metricId } from '../testing/local';
import { statsLog } from './fixtures';
import { chooseMetric, getPlace, startStatsPlace } from './place';
import { StatsView } from './StatsView';

const showView = vi.fn();
const saveHash = vi.fn();

beforeEach(() => {
  fakeToday('2026-12-08'); // a Tuesday
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom has none: a laptop, with less motion.
  window.matchMedia = vi.fn((asked: string) => ({ matches: !asked.includes('max-width') }) as MediaQueryList);
  seedStore(statsLog());
  startStatsPlace({ view: 'stats' });
  registerNav({ showView, saveHash });
});

const open = () => render(<StatsView open={true} />);
/** The dates the range covers, as its button says them. */
const dates = () => document.querySelector('.rangebar-dates')?.textContent;
const range = (name: string) =>
  within(screen.getByRole('radiogroup', { name: 'Range' })).getByRole('radio', { name }) as HTMLInputElement;
const by = (name: string) =>
  within(screen.getByRole('radiogroup', { name: 'Group by' })).getByRole('radio', { name }) as HTMLInputElement;
const chart = () => within(document.getElementById('chart-panel')!).getByRole('slider');
const lastMonth = () => {
  fireEvent.click(range('Month'));
  fireEvent.click(screen.getByRole('button', { name: 'Earlier' }));
};
const card = (key: string) => document.querySelector<HTMLElement>('.statcard[data-key="' + metricId(key) + '"]')!;

test('nothing is drawn until the tab opens; then this week, charting the first metric', () => {
  const { rerender } = render(<StatsView open={false} />);
  expect(document.querySelector('.rangebar')).toBeNull();
  rerender(<StatsView open={true} />);
  expect(dates()).toBe('This week');
  expect(range('Week').checked).toBe(true);
  expect(chart().getAttribute('aria-label')).toBe('Sleep, one place at a time');
  expect(document.querySelector('.headline')!.textContent).toMatch(/^8 hThis week · a day on average, over 1 day/);
  expect(card('sleep').hasAttribute('data-turned')).toBe(false);
  expect(saveHash).toHaveBeenCalled();
});

test('a range by its name; the chart picks its grouping again', () => {
  open();
  fireEvent.click(range('Month'));
  fireEvent.click(by('Week'));
  expect(getPlace()).toMatchObject({ range: 'month', gran: 'week' });
  fireEvent.click(range('3 months'));
  expect(dates()).toBe('Oct – Dec 2026');
  expect(getPlace().gran).toBeNull();
  expect(by('Day').checked).toBe(true);
});

test('the chart’s grouping and metric draw the chart alone, not the cards and tables under it again', () => {
  open();
  fireEvent.click(range('3 months'));
  // Only a card and the months read a metric's goals, while the chart is on another one.
  const def = defOf('coffee');
  const { goals } = def;
  let reads = 0;
  Object.defineProperty(def, 'goals', { get: () => (reads++, goals) });
  fireEvent.click(by('Week'));
  expect(chart().getAttribute('aria-label')).toBe('Sleep, one place at a time');
  fireEvent.click(by('Month'));
  act(() => chooseMetric(metricId('happy')));
  expect(chart().getAttribute('aria-label')).not.toBe('Sleep, one place at a time');
  expect(reads).toBe(0);
  // A new range, or something logged, still draws them.
  fireEvent.click(range('Month'));
  expect(reads).toBeGreaterThan(0);
  reads = 0;
  act(() => putLogDay('2026-12-08', logged('2026-12-08', { coffee: 1 })));
  expect(reads).toBeGreaterThan(0);
});

test('the arrows go to the whole month before and back, and the range pressed again returns to today’s', () => {
  open();
  fireEvent.click(range('Month'));
  expect(dates()).toBe('December 2026');
  const arrow = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
  expect(arrow('Later').disabled).toBe(true);
  fireEvent.click(arrow('Earlier'));
  expect(dates()).toBe('November 2026');
  expect(arrow('Earlier').disabled).toBe(true); // the data starts on 1 November
  fireEvent.click(arrow('Later'));
  expect(getPlace()).toMatchObject({ range: 'month', at: '' });
  fireEvent.click(arrow('Earlier'));
  fireEvent.click(range('Month'));
  expect(dates()).toBe('December 2026');
});

const datesButton = () => document.querySelector<HTMLElement>('.rangebar-dates')!;
const box = (side: 'from' | 'to') => document.getElementById('r-' + side) as HTMLInputElement;
const boxes = () => [box('from').value, box('to').value];
const see = () => document.querySelector<HTMLButtonElement>('.twodates button[type="submit"]')!;

test('two dates on one calendar: nothing changes until they are asked for, and they never swap', () => {
  open();
  expect(datesButton().getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(datesButton());
  expect(datesButton().getAttribute('aria-expanded')).toBe('true');
  expect([boxes(), see().textContent]).toEqual([['7 Dec 2026', '8 Dec 2026'], 'See 2 days']);
  // 10 to 20 November, and then from 24 November to 3 December.
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  fireEvent.click(dayIn('2026-11-10'));
  expect([boxes(), see().disabled, dates()]).toEqual([['10 Nov 2026', ''], true, 'This week']);
  fireEvent.click(dayIn('2026-11-20'));
  expect([boxes(), see().textContent, dates()]).toEqual([['10 Nov 2026', '20 Nov 2026'], 'See 11 days', 'This week']);
  fireEvent.click(dayIn('2026-11-24'));
  expect(boxes()).toEqual(['24 Nov 2026', '']);
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  fireEvent.pointerEnter(dayIn('2026-12-03'));
  expect(document.querySelectorAll('.in-band')).toHaveLength(10); // over both months: the band follows the mouse
  fireEvent.click(dayIn('2026-12-03'));
  expect(see().textContent).toBe('See 10 days');
  fireEvent.click(see());
  expect([dates(), openCalendar()]).toEqual(['24 Nov – 3 Dec 2026', null]);
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-24', to: '2026-12-03' });
  expect([...document.querySelectorAll<HTMLInputElement>('.rangebar input:checked')].map((x) => x.value)).toEqual([
    'day', // no named range is on
  ]);
});

test('closed with Esc, by its button or by a press outside, Stats stays where it was', () => {
  open();
  const ways = [
    () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' }),
    () => fireEvent.click(datesButton()),
    () => fireEvent.pointerDown(document.body),
  ];
  for (const close of ways) {
    fireEvent.click(datesButton());
    fireEvent.click(dayIn('2026-12-01'));
    fireEvent.click(dayIn('2026-12-04'));
    expect(see().textContent).toBe('See 4 days');
    close();
    expect([openCalendar(), dates()]).toEqual([null, 'This week']);
  }
  // And the same days asked for are the same range, not two dates.
  fireEvent.click(datesButton());
  fireEvent.click(see());
  expect([getPlace().range, dates()]).toEqual(['week', 'This week']);
});

test('typed: what isn’t a day stays there, a "From" after the "To" empties it, and a whole month is that month', () => {
  open();
  fireEvent.click(datesButton());
  typeDate(box('from'), 'soon');
  expect([boxes(), see().disabled]).toEqual([['soon', '8 Dec 2026'], true]);
  typeDate(box('from'), '');
  expect(see().disabled).toBe(true);
  typeDate(box('from'), '16/11');
  expect([boxes(), see().textContent]).toEqual([['16 Nov 2026', '8 Dec 2026'], 'See 23 days']);
  typeDate(box('to'), '10/11'); // before the "From": it says which day it can be
  expect([boxes(), see().disabled]).toEqual([['16 Nov 2026', '10/11'], true]);
  expect(screen.getByText('The first day you can choose is 16 Nov 2026.')).toBeTruthy();
  typeDate(box('from'), '1/11'); // and now it is one
  expect([boxes(), see().textContent]).toEqual([['1 Nov 2026', '10 Nov 2026'], 'See 10 days']);
  typeDate(box('from'), '20/11');
  expect(boxes()).toEqual(['20 Nov 2026', '']);
  typeDate(box('from'), '1/11');
  typeDate(box('to'), '30/11');
  expect(dates()).toBe('This week');
  fireEvent.submit(document.querySelector('.twodates')!);
  expect([dates(), range('Month').checked]).toEqual(['November 2026', true]);
  fireEvent.click(screen.getByRole('button', { name: 'Later' }));
  expect(getPlace()).toMatchObject({ range: 'month', at: '' });
});

test('from an event of the Timeline to today, or to another event; all of them behind "More"', () => {
  const event = (day: string, title: string, text = ''): TimelineEvent => ({
    id: day + title,
    day,
    title,
    text,
    tags: [],
    kind: 'note',
    goal: null,
  });
  seedStore({
    ...statsLog(),
    events: [
      event('2026-11-10', 'Moved house'),
      event('2026-11-20', 'New job'),
      event('2026-11-20', '', 'First day at the office'),
      event('2026-11-12', 'Flu'),
      event('2026-11-05', 'Trip to Rome'),
      event('2020-01-01', 'Before the log'),
    ],
  });
  open();
  fireEvent.click(datesButton());
  const group = () => within(screen.getByRole('group', { name: /an event/ }));
  const chips = () =>
    group()
      .getAllByRole('button')
      .map((b) => b.textContent);
  // Newest first; two on one day are the same end of a range.
  expect(chips()).toEqual(['New job, First day at the office', 'Flu', 'Moved house', 'More']);
  expect(screen.getByText('From an event')).toBeTruthy();
  fireEvent.click(group().getByRole('button', { name: 'Moved house' }));
  expect([boxes(), see().textContent]).toEqual([['10 Nov 2026', '8 Dec 2026'], 'See 29 days']);
  // Until another is picked: by its day, or a later event.
  expect(screen.getByText('To an event')).toBeTruthy();
  fireEvent.click(group().getByRole('button', { name: /New job/ }));
  expect(boxes()).toEqual(['10 Nov 2026', '20 Nov 2026']);
  fireEvent.click(group().getByRole('button', { name: 'More' }));
  const list = [...document.querySelectorAll<HTMLElement>('.twodates-list button')];
  expect(list.map((b) => b.textContent)).toEqual([
    'New job, First day at the office20 Nov 2026',
    'Flu12 Nov 2026',
    'Moved house10 Nov 2026',
    'Trip to Rome5 Nov 2026',
  ]);
  expect(document.activeElement).toBe(list[0]);
  fireEvent.click(list[3]!);
  expect([boxes(), document.querySelector('.twodates-list')]).toEqual([['5 Nov 2026', '8 Dec 2026'], null]);
  expect((document.activeElement as HTMLElement).dataset.day).toBe('2026-11-05');
  expect(dates()).toBe('This week');
  fireEvent.click(see());
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-05', to: '2026-12-08' });
});

test('"Chart it", behind a card, charts that metric and brings the chart into view; the card stays turned', () => {
  open();
  fireEvent.click(within(card('happy')).getByRole('button', { name: 'Happiness, show records' }));
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled(); // turning a card doesn't touch the chart
  expect(getPlace().metric).not.toBe(metricId('happy'));
  fireEvent.click(within(card('happy')).getByRole('button', { name: 'Chart it' }));
  expect((document.getElementById('chart-metric') as HTMLSelectElement).value).toBe(metricId('happy'));
  expect(chart().getAttribute('aria-label')).toBe('Happiness, one place at a time');
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  expect(card('happy').dataset.turned).toBe('true');
});

test('a second metric is on the same chart, each with its number and its own scale', () => {
  open();
  fireEvent.click(range('Month'));
  fireEvent.change(document.getElementById('chart-compare')!, { target: { value: metricId('gym') } });
  expect(chart().getAttribute('aria-label')).toBe('Sleep or Gym, one place at a time');
  expect(document.querySelectorAll('.headline')).toHaveLength(2);
  expect([...document.querySelectorAll('.axis-words')].map((x) => x.textContent)).toEqual([
    'Sleep, hours',
    'Gym, days done a week',
  ]);
  expect(document.querySelectorAll('#chart-panel path.curve:not(.is-dot)')).toHaveLength(2);
  expect(document.querySelector('#chart-panel .guide')).toBeNull(); // no goal lines with two
  expect(by('Day').disabled).toBe(false);
  expect(screen.getByRole('button', { name: 'Explain this pair' })).toBeTruthy();
});

test('the table under the chart stays open when the chart is drawn again', () => {
  open();
  const details = document.querySelector('#chart-table') as HTMLDetailsElement;
  expect(details.querySelector('table')).toBeNull(); // its rows are made once it is opened
  details.open = true;
  fireEvent(details, new Event('toggle'));
  expect(within(details).getByRole('columnheader', { name: 'Day' })).toBeTruthy();
  fireEvent.click(range('Month'));
  fireEvent.click(by('Week'));
  expect(document.querySelector<HTMLDetailsElement>('#chart-table')?.open).toBe(true);
  expect(within(details).getByRole('columnheader', { name: 'Week' })).toBeTruthy();
});

test('a month opens in the chart, as the month it is', () => {
  open();
  fireEvent.click(range('All'));
  fireEvent.click(screen.getByRole('button', { name: /^Happiness, November 2026:/ }));
  expect(getPlace()).toMatchObject({ range: 'month', at: '2026-11-01', metric: metricId('happy') });
  expect(dates()).toBe('November 2026');
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
});

test('with nothing logged yet, one message and the way to the Log: no range, chart, card or table', () => {
  for (const defs of [statsLog().defs!, { metrics: [] }]) {
    seedStore({ defs });
    const { unmount } = open();
    expect(screen.getByText('Nothing logged yet. Your numbers show here once you log something.')).toBeTruthy();
    for (const part of ['.rangebar', '#chart-panel', '#stat-cards', 'table', '.needsmore'])
      expect(document.querySelector(part)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Go to the Log' }));
    expect(showView.mock.lastCall?.[0]).toBe('today');
    unmount();
  }
});

test('the first days: a part that needs more of them is one line that says what is missing', () => {
  const lines = () => [...document.querySelectorAll('.needsmore')].map((p) => p.textContent);
  const start = '2026-12-07';
  const first = logged('2026-12-07', { sleep: 7, happy: 6 });
  seedStore({ defs: { ...statsLog().defs!, start }, log: [first] });
  open();
  expect(lines()).toEqual([
    'Months at a glance needs a second month. It opens on 1 January.',
    'By weekday needs 1 more week.',
    'How your metrics move together needs 6 more days with two metrics logged.',
  ]);
  expect(card('sleep').textContent).toContain('7 h');
  expect(card('sleep').querySelector('.sc-change')).toBeNull(); // no period before to compare with
});

test('the screen has its name, and nothing in it leads to a view of Records', () => {
  open();
  expect(screen.getByRole('heading', { name: 'Stats' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Records' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Every metric in this range' })).toBeTruthy();
});

test('"Days with nothing logged: 1 of 30" under the range, with the ones skipped whole, and a way to the days to fill in', async () => {
  open();
  lastMonth();
  const line = () => document.getElementById('range-nothing');
  expect(line()!.textContent).toBe('Days with nothing logged: 1 of 30 Days to fill in');
  // The day with nothing logged, skipped whole: still nothing logged, and said apart, as it is no longer to fill in.
  const [quiet] = listDays('2026-11-01', '2026-11-30').filter((d) => !loggedAtAll(d));
  await act(async () => setSkipped([{ day: quiet!, metric: null }]));
  expect(line()!.textContent).toBe('Days with nothing logged: 1 of 30 · 1 skipped or paused Days to fill in');
  fireEvent.click(within(line()!).getByRole('button', { name: 'Days to fill in' }));
  expect(showView).toHaveBeenCalledWith('today', undefined);
  expect(renderHook(() => useFillOpen()).result.current).toBe(true);
  act(() => setFillOpen(false));
  // A metric with a goal says how many of the range's days were skipped, without a judgement; one without, nothing.
  expect(within(card('sleep')).getByText(/1 skipped$/)).toBeTruthy();
  expect(card('happy').textContent).not.toContain('skipped');
});

test('with something logged on every day of the range, the line is not there', () => {
  open();
  lastMonth();
  const [quiet] = listDays('2026-11-01', '2026-11-30').filter((d) => !loggedAtAll(d));
  act(() => putLogDay(quiet!, logged(quiet!, { sleep: 7 })));
  expect(document.getElementById('range-nothing')).toBeNull();
});

test('the line counts only the days from where the data starts to yesterday, as the days to fill in do', () => {
  open();
  // This week: today isn't over, and Monday is logged, so there is no line.
  expect(document.getElementById('range-nothing')).toBeNull();
  // This year starts long before the data (1 November): only 1 November to yesterday count, and only the 1st is empty.
  fireEvent.click(range('Year'));
  expect(document.getElementById('range-nothing')!.textContent).toBe(
    'Days with nothing logged: 1 of 37 Days to fill in',
  );
});

test('on the first day of a new log, there is no line', () => {
  seedStore({ defs: { ...statsLog().defs!, start: '2026-12-08' }, log: [logged('2026-12-08', { sleep: 7 })] });
  open();
  expect(document.getElementById('range-nothing')).toBeNull();
  lastMonth();
  expect(document.getElementById('range-nothing')).toBeNull();
});
