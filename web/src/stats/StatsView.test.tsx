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
import { chooseGran, chooseMetric, choosePreset, getPlace, startStatsPlace } from './place';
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
const summary = () => document.getElementById('range-summary')?.textContent;
const card = (key: string) => document.querySelector<HTMLElement>('.statcard[data-key="' + metricId(key) + '"]')!;

test('nothing is drawn until the tab opens; then this week, charting the first metric', () => {
  const { rerender } = render(<StatsView open={false} />);
  expect(document.getElementById('range-summary')).toBeNull();
  rerender(<StatsView open={true} />);
  expect(summary()).toMatch(/^Monday, 7 December 2026 – Tuesday, 8 December 2026 · 2 days, 1 logged\./);
  expect(screen.getByRole('button', { name: 'This week' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('img', { name: 'Sleep, hours, 2 days' })).toBeTruthy();
  expect(card('sleep').getAttribute('aria-pressed')).toBe('true');
  expect(saveHash).toHaveBeenCalled();
});

test('a preset changes the range; the chart picks its grouping again', () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Week' }));
  expect(getPlace().gran).toBe('week');
  fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
  expect(summary()).toMatch(/^Sunday, 1 November 2026 – Monday, 30 November 2026 · 30 days, 29 logged\./);
  expect(getPlace().gran).toBeNull();
  expect(screen.getByRole('button', { name: 'Day' }).getAttribute('aria-pressed')).toBe('true');
});

test('dates picked by hand make a custom range', () => {
  open();
  fireEvent.change(document.getElementById('r-from')!, { target: { value: '2026-11-16' } });
  expect(summary()).toMatch(/^Monday, 16 November 2026 – Tuesday, 8 December 2026/);
  expect(screen.getByRole('button', { name: 'This week' }).getAttribute('aria-pressed')).toBe('false');
});

test('a click on a card charts that metric and brings the chart into view', () => {
  open();
  fireEvent.click(card('happy'));
  expect(card('happy').getAttribute('aria-pressed')).toBe('true');
  expect((document.getElementById('chart-metric') as HTMLSelectElement).value).toBe(metricId('happy'));
  expect(screen.getByRole('img', { name: /^Happiness, rating \(0–10\)/ })).toBeTruthy();
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
});

test('comparing stacks a second chart, and yes/no habits can’t be shown day by day', () => {
  open();
  fireEvent.change(document.getElementById('chart-compare')!, { target: { value: metricId('gym') } });
  expect(screen.getAllByRole('img')).toHaveLength(2);
  const day = screen.getByRole('button', { name: 'Day' }) as HTMLButtonElement;
  expect(day.disabled).toBe(true);
  expect(day.title).toBe('Yes/no habits are shown per week or month');
  expect(screen.getByRole('button', { name: 'Explain this pair' })).toBeTruthy();
});

test('the arrow keys walk the chart with the same tooltip as hovering', async () => {
  open();
  const chart = document.querySelector<HTMLElement>('.tschart')!;
  chart.focus();
  fireEvent.keyDown(chart, { key: 'ArrowRight' });
  await act(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  const tip = screen.getByRole('tooltip', { hidden: true });
  expect(tip.hidden).toBe(false);
  expect(tip.textContent).toContain('Monday, 7 December 2026');
  expect(tip.textContent).toContain('8 h');
  expect(chart.querySelector('.guide')?.getAttribute('visibility')).toBe('visible');
  fireEvent.keyDown(chart, { key: 'Escape' });
  expect(tip.hidden).toBe(true);
  expect(chart.querySelector('.guide')?.getAttribute('visibility')).toBe('hidden');
});

test('the table under the chart stays open when the chart is drawn again', () => {
  open();
  const details = document.querySelector('#chart-table details') as HTMLDetailsElement;
  details.open = true;
  fireEvent.click(screen.getByRole('button', { name: 'Month' }));
  expect(document.querySelector<HTMLDetailsElement>('#chart-table details')?.open).toBe(true);
  expect(within(details).getByRole('columnheader', { name: 'Month' })).toBeTruthy();
});

test('a month opens in the chart, as a custom range', () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'All time' }));
  fireEvent.click(screen.getByRole('button', { name: /^Happiness, November 2026:/ }));
  // All time starts where the data does (the metrics' first day, 1 November), so its November starts there too.
  expect(getPlace()).toMatchObject({
    range: 'custom',
    from: '2026-11-01',
    to: '2026-11-30',
    metric: metricId('happy'),
  });
  expect((document.getElementById('r-from') as HTMLInputElement).value).toBe('2026-11-01');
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
  act(() => choosePreset('month'));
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
  fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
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
  fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
  const [quiet] = listDays('2026-11-01', '2026-11-30').filter((d) => !loggedAtAll(d));
  act(() => putLogDay(quiet!, logged(quiet!, { sleep: 7 })));
  expect(document.getElementById('range-nothing')).toBeNull();
});

test('the line counts only the days from where the data starts to yesterday, as the days to fill in do', () => {
  open();
  // This week: today isn't over, and Monday is logged, so there is no line.
  expect(document.getElementById('range-nothing')).toBeNull();
  // This year starts long before the data (1 November): only 1 November to yesterday count, and only the 1st is empty.
  fireEvent.click(screen.getByRole('button', { name: 'This year' }));
  expect(document.getElementById('range-nothing')!.textContent).toBe(
    'Days with nothing logged: 1 of 37 Days to fill in',
  );
});

test('on the first day of a new log, there is no line', () => {
  seedStore({ defs: { ...statsLog().defs!, start: '2026-12-08' }, log: [logged('2026-12-08', { sleep: 7 })] });
  open();
  expect(document.getElementById('range-nothing')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
  expect(document.getElementById('range-nothing')).toBeNull();
});
