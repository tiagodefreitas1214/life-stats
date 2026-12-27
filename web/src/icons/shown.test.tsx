// @vitest-environment jsdom
// A metric's icon sits beside its name wherever the name heads it: inside the ring of its row on the Log, the Stats card and chart, the
// Timeline's month in numbers and Settings → Metrics. It is hidden from screen readers (the name says it), and a name
// this version doesn't offer draws nothing.
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { LogView } from '../log/LogView';
import { loadDay, setDayUi } from '../log/session';
import { registerNav } from '../nav';
import { Metrics } from '../settings/Metrics';
import { startStatsPlace } from '../stats/place';
import { statsLog } from '../stats/fixtures';
import { StatsView } from '../stats/StatsView';
import { fakeToday } from '../testing/clock';
import { seedStore, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { MonthNumbers } from '../timeline/MonthNumbers';

const TODAY = '2026-12-08';
const icons = (rows: EditableRows) => {
  rows.metrics.find((m) => m.id === metricId('sleep'))!.icon = 'moon';
  rows.metrics.find((m) => m.id === metricId('coffee'))!.icon = 'an-icon-from-a-later-version';
};

beforeEach(() => {
  fakeToday(TODAY);
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList);
  seedStore({ ...statsLog(), define: icons });
  registerNav({ showView: vi.fn(), saveHash: () => {} });
  setDayUi({ present: (apply) => apply() });
});

/** The icon drawn in the element that holds a metric's name, if any; that element must be there. */
const iconBeside = (holder: Element | null | undefined) => {
  expect(holder, 'the element with the name').toBeTruthy();
  return holder!.querySelector('svg.icon');
};
const named = (text: string, selector: string) =>
  [...document.querySelectorAll(selector)].find((e) => e.textContent?.includes(text));

test('on the Log, inside the ring at the start of its row, hidden from screen readers', () => {
  loadDay(TODAY);
  render(<LogView />);
  const place = (key: string) => document.querySelector('#card-' + metricId(key) + ' .place');
  expect(iconBeside(place('sleep'))?.closest('[aria-hidden="true"]')).toBeTruthy();
  expect(place('sleep')!.textContent).toBe('');
  expect(iconBeside(place('coffee'))).toBeNull();
});

test('on the Stats card and above its chart', () => {
  startStatsPlace({ view: 'stats', metric: metricId('sleep') });
  render(
    <>
      <StatsView open={true} />
    </>,
  );
  expect(iconBeside(document.querySelector('.statcard[data-key="' + metricId('sleep') + '"] .sc-head'))).not.toBeNull();
  expect(iconBeside(document.querySelector('.statcard[data-key="' + metricId('coffee') + '"] .sc-head'))).toBeNull();
  const charted = document.getElementById('chart-metric') as HTMLSelectElement;
  expect(charted.selectedOptions[0]!.text).toBe('Sleep');
  expect(iconBeside(charted.closest('.pick'))).not.toBeNull();
});

test('in the Timeline’s month in numbers, and in Settings → Metrics', () => {
  render(<MonthNumbers month="2026-11" />);
  fireEvent.click(screen.getByRole('button', { name: /^The month in numbers/ }));
  expect(iconBeside(named('Sleep', 'th[scope="row"]'))).not.toBeNull();
  expect(iconBeside(named('Coffee', 'th[scope="row"]'))).toBeNull();
  render(<Metrics />);
  expect(iconBeside(document.getElementById('set-metric-' + metricId('sleep')))).not.toBeNull();
  expect(iconBeside(document.getElementById('set-metric-' + metricId('coffee')))).toBeNull();
});
