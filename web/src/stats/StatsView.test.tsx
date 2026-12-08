// @vitest-environment jsdom
// The Stats tab as the user meets it: the range, the chart and its controls, the cards, the months and weekdays,
// everything logged, the export links, and the correlation panel corrview.js still draws (recorded here).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { TipLayer } from '../charts/tip';
import { renderCorrelations } from '../corrview.js';
import { setRepository } from '../data';
import { goDay } from '../log/session';
import { registerNav } from '../nav';
import { DEFAULT_SETTINGS, SETTING_VALUES } from '../repository/fixtures';
import { MemoryRepository } from '../repository/memory';
import { LOG_CONFIG } from '../log/fixtures';
import { loadStatsLog } from './fixtures';
import { getPlace, startStatsPlace } from './place';
import { StatsView } from './StatsView';

vi.mock('../log/session', () => ({ goDay: vi.fn() }));
vi.mock('../corrview.js', () => ({ bindCorr: vi.fn(), renderCorrelations: vi.fn(), openPair: vi.fn() }));

const showView = vi.fn();
const saveHash = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12)); // Tuesday 8 December 2026, noon
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  setRepository(
    new MemoryRepository({ config: LOG_CONFIG, settings: DEFAULT_SETTINGS, settingOptions: SETTING_VALUES }),
  );
  loadStatsLog();
  startStatsPlace({ view: 'stats' });
  registerNav({ showView, saveHash });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = () =>
  render(
    <>
      <StatsView open={true} />
      <TipLayer />
    </>,
  );
const summary = () => document.getElementById('range-summary')?.textContent;
const card = (key: string) => document.querySelector<HTMLElement>('.statcard[data-key="' + key + '"]')!;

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
  expect((document.getElementById('chart-metric') as HTMLSelectElement).value).toBe('happy');
  expect(screen.getByRole('img', { name: /^Happiness, rating \(0–10\)/ })).toBeTruthy();
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
});

test('comparing stacks a second chart, and yes/no habits can’t be shown day by day', () => {
  open();
  fireEvent.change(document.getElementById('chart-compare')!, { target: { value: 'gym' } });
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
  // All time starts on the first day logged, so its November starts there too.
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-02', to: '2026-11-30', metric: 'happy' });
  expect((document.getElementById('r-from') as HTMLInputElement).value).toBe('2026-11-02');
});

test('a day in Everything logged opens on the Log tab', () => {
  open();
  fireEvent.click(screen.getByTitle('Edit Monday, 7 December 2026'));
  expect(showView.mock.calls[0]?.[0]).toBe('today');
  expect(goDay).toHaveBeenCalledWith('2026-12-07');
});

test('the export links come from the repository', () => {
  open();
  expect(screen.getByRole('link', { name: 'Everything (JSON)' }).getAttribute('href')).toBe('memory:export/data.json');
});

test('the correlation panel keeps what corrview.js drew, and is drawn again for a new range', () => {
  open();
  expect(renderCorrelations).toHaveBeenLastCalledWith('2026-12-07', '2026-12-08');
  const findings = document.getElementById('corr-findings')!;
  findings.textContent = 'drawn by corrview.js';
  fireEvent.click(screen.getByRole('button', { name: 'Last week' }));
  expect(renderCorrelations).toHaveBeenLastCalledWith('2026-11-30', '2026-12-06');
  expect(document.getElementById('corr-findings')).toBe(findings);
  expect(findings.textContent).toBe('drawn by corrview.js');
});
