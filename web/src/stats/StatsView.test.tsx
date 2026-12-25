// @vitest-environment jsdom
// The Stats tab as the user meets it: the range, the chart and its controls, the cards, the months and weekdays,
// everything logged, the days with nothing logged (step 5.11b). CorrelationsPanel.test.tsx covers the correlation panel. (Exports come back in step 4.6.)
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { TipLayer } from '../charts/tip';
import { DEFS, loggedAtAll, putLogDay, setDefinitions, setSkipped } from '../data';
import { setLanguage } from '../i18n';
import { getDayState, loadDay, setDayUi } from '../log/session';
import { setFillOpen, useFillOpen } from '../missing/panel';
import { registerNav } from '../nav';
import { fakeToday } from '../testing/clock';
import { logged, seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { metricId } from '../testing/local';
import { statsLog } from './fixtures';
import { chooseGran, chooseMetric, chooseRange, getPlace, startStatsPlace } from './place';
import * as tables from './tables';
import { StatsView } from './StatsView';

const showView = vi.fn();
const saveHash = vi.fn();

beforeEach(() => {
  fakeToday('2026-12-08'); // a Tuesday
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  seedStore(statsLog());
  startStatsPlace({ view: 'stats' });
  registerNav({ showView, saveHash });
});

const open = () =>
  render(
    <>
      <StatsView open={true} />
      <TipLayer />
    </>,
  );
/** The dates the range covers, as its button says them. */
const dates = () => document.querySelector('.rangebar-dates')?.textContent;
const range = (name: string) =>
  within(screen.getByRole('radiogroup', { name: 'Range' })).getByRole('radio', { name }) as HTMLInputElement;
const by = (name: string) =>
  within(screen.getByRole('radiogroup', { name: 'Group by' })).getByRole('radio', { name }) as HTMLInputElement;
const chart = () => screen.getByRole('slider');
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
  expect(card('sleep').getAttribute('aria-pressed')).toBe('true');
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

test('dates picked by hand make a range of their own, in either order; one still empty changes nothing', () => {
  open();
  const button = document.querySelector('.rangebar-dates')!;
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(document.getElementById('r-from')).toBeNull();
  fireEvent.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  const box = (id: string) => document.getElementById(id) as HTMLInputElement;
  expect([box('r-from').value, box('r-to').value]).toEqual(['2026-12-07', '2026-12-08']);
  fireEvent.change(box('r-from'), { target: { value: '' } });
  expect(dates()).toBe('This week');
  fireEvent.change(box('r-from'), { target: { value: '2026-11-16' } });
  expect(dates()).toBe('16 Nov – 8 Dec 2026');
  expect([...document.querySelectorAll<HTMLInputElement>('.rangebar input:checked')].map((x) => x.value)).toEqual([
    'day', // no named range is on
  ]);
  fireEvent.change(box('r-to'), { target: { value: '2026-11-10' } });
  expect([box('r-from').value, box('r-to').value]).toEqual(['2026-11-10', '2026-11-16']);
});

test('from an event of the Timeline to today, or to another event', () => {
  seedStore({
    ...statsLog(),
    events: [
      { id: '1', day: '2026-11-10', title: 'Moved house', text: '', tags: [] },
      { id: '2', day: '2026-11-20', title: 'New job', text: '', tags: [] },
      { id: '3', day: '2026-11-20', title: '', text: 'First day at the office', tags: [] },
    ],
  });
  open();
  fireEvent.click(document.querySelector('.rangebar-dates')!);
  const select = (id: string) => document.getElementById(id) as HTMLSelectElement;
  // Newest first; two on one day are the same end of a range.
  expect([...select('r-from-event').options].map((o) => o.text)).toEqual([
    'Choose…',
    '20 Nov · New job, First day at the office',
    '10 Nov · Moved house',
  ]);
  fireEvent.change(select('r-from-event'), { target: { value: '2026-11-10' } });
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-10', to: '2026-12-08' });
  fireEvent.change(select('r-to-event'), { target: { value: '2026-11-20' } });
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-10', to: '2026-11-20' });
  expect(select('r-from-event').value).toBe('2026-11-10');
});

test('a click on a card charts that metric and brings the chart into view', () => {
  open();
  fireEvent.click(card('happy'));
  expect(card('happy').getAttribute('aria-pressed')).toBe('true');
  expect((document.getElementById('chart-metric') as HTMLSelectElement).value).toBe(metricId('happy'));
  expect(chart().getAttribute('aria-label')).toBe('Happiness, one place at a time');
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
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
  expect(document.querySelectorAll('path.curve:not(.is-dot)')).toHaveLength(2);
  expect(document.querySelector('.guide')).toBeNull(); // no goal lines with two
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

test('a day in Everything logged opens on the Log tab', async () => {
  // The real day session, not a mock: with isolate off, a mock may miss a view another file imported first.
  setDayUi({ confirm: () => true, present: (apply) => apply() });
  loadDay('2026-12-08');
  open();
  fireEvent.click(screen.getByTitle('Edit Monday, 7 December 2026'));
  expect(showView.mock.calls[0]?.[0]).toBe('today');
  await waitFor(() => expect(getDayState().day).toBe('2026-12-07'));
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
    'Months at a glance needs a range that covers two months or more.',
    'By weekday needs 1 more week in this range.',
    'How your metrics move together needs 6 more days in this range with two metrics logged.',
  ]);
  expect(card('sleep').textContent).toContain('7 h');
  expect(card('sleep').querySelector('.delta')).toBeNull(); // no period before to compare with
});

test('Everything logged is drawn again when what it shows can change, not for a new grouping or charted metric', () => {
  const cells = vi.spyOn(tables, 'loggedCell');
  open();
  const drawnAgain = () => {
    const n = cells.mock.calls.length;
    cells.mockClear();
    return n > 0;
  };
  const table = () => document.getElementById('log')!.textContent;
  expect(drawnAgain()).toBe(true);
  act(() => chooseGran('week'));
  expect(drawnAgain()).toBe(false);
  act(() => chooseMetric(metricId('happy')));
  expect(drawnAgain()).toBe(false);
  // The log: coffee on Monday goes from 2 to 5.
  act(() => putLogDay('2026-12-07', logged('2026-12-07', { sleep: 6, coffee: 5 })));
  expect(drawnAgain()).toBe(true);
  expect(table()).toContain('5');
  // The definitions: a new short name.
  act(() =>
    setDefinitions({
      ...DEFS!,
      metrics: DEFS!.metrics.map((d) =>
        d.metric.id === metricId('coffee') ? { ...d, metric: { ...d.metric, short_name: 'Cafe' } } : d,
      ),
    }),
  );
  expect(drawnAgain()).toBe(true);
  expect(table()).toContain('Cafe');
  // The range.
  act(() => chooseRange('month'));
  expect(drawnAgain()).toBe(true);
  // The language.
  try {
    act(() => setLanguage('es'));
    expect(drawnAgain()).toBe(true);
    expect(within(document.getElementById('log')!).getByRole('columnheader', { name: 'Día' })).toBeTruthy();
  } finally {
    act(() => setLanguage('en'));
    cells.mockRestore();
  }
});

test('the screen has its name, and a plain link to Records', () => {
  open();
  expect(screen.getByRole('heading', { name: 'Stats' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Records' }));
  expect(showView).toHaveBeenCalledWith('records', undefined);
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
  expect(card('sleep').querySelector('.sc-goaltext')!.textContent).toMatch(/ · 1 skipped$/);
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
