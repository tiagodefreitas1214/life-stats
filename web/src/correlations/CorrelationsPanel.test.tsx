// @vitest-environment jsdom
// How your metrics move together, as the user meets it: the findings, a pair picked from them or from the grid,
// Same day / Next day, the pair explained with its chart, and a pair opened from the compare chart.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { registerNav } from '../nav';
import { TEST_METRICS } from '../testing/definitions';
import { seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { CorrelationsPanel } from './CorrelationsPanel';
import { FROM, TO, corrLog } from './fixtures';
import { chooseLag, corrHashParts, getCorr, openPair, startCorr } from './selection';

const saveHash = vi.fn();
const id = metricId;

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  seedStore(corrLog());
  startCorr({ view: 'stats' });
  registerNav({ showView: vi.fn(), saveHash });
});

const draw = () => render(<CorrelationsPanel from={FROM} to={TO} version={1} />);
const detail = () => document.getElementById('corr-detail')!;
/** Opens the grid of all pairs; jsdom says a <details> was opened only later. */
function openGrid() {
  const all = document.querySelector<HTMLDetailsElement>('details.allpairs')!;
  all.open = true;
  fireEvent(all, new Event('toggle'));
}

test('the findings come by direction, and the clearest pair is explained', () => {
  draw();
  const together = screen.getByRole('heading', { name: 'Tend to move together' }).parentElement!;
  expect(within(together).getByRole('button', { name: /^Sleep & Happiness/ })).toBeTruthy();
  const opposite = screen.getByRole('heading', { name: 'Tend to move in opposite directions' }).parentElement!;
  expect(within(opposite).getByRole('button', { name: /^Sleep & Energy/ })).toBeTruthy();
  expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toMatch(/ × /);
  expect(within(detail()).getByRole('img', { name: /^r = / })).toBeTruthy(); // the gauge
  expect(detail().textContent).toContain('Correlation is not causation.');
});

test('a finding picks its pair, explains it with a scatter, and goes into the address', () => {
  draw();
  const finding = screen.getByRole('button', { name: /^Sleep & Happiness/ });
  fireEvent.click(finding);
  expect(finding.getAttribute('aria-pressed')).toBe('true');
  expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe('Sleep × Happiness');
  expect(within(detail()).getByRole('img', { name: 'Happiness against Sleep, one dot per day' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'What it could mean' })).toBeTruthy();
  expect(corrHashParts()).toEqual(['pair=' + id('sleep') + ',' + id('happy')]);
  expect(saveHash).toHaveBeenCalled();
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
});

test('a square of the grid picks its pair; a yes/no habit is drawn as rows of dots', () => {
  draw();
  expect(document.querySelector('.corrcell')).toBeNull(); // drawn once it is opened: many metrics are many squares
  openGrid();
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Gym: / }));
  expect(getCorr().pair).toEqual([id('sleep'), id('gym')]);
  expect(within(detail()).getByRole('img', { name: 'Sleep on days with and without Gym' })).toBeTruthy();
  expect(detail().textContent).toContain('Days with Gym: Sleep averages');
});

test('a pair that never changed, or with too few days, says so', () => {
  draw();
  openGrid();
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Coffee: / }));
  expect(detail().textContent).toContain('Coffee was the same on every one of these days');
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Screen time: / }));
  expect(detail().textContent).toContain('Only 0 days with both logged in this range.');
});

test('Next day compares each metric with the others the day after', () => {
  draw();
  openGrid();
  const next = within(screen.getByRole('group', { name: 'Compare' })).getByRole('button', { name: 'Next day' });
  fireEvent.click(next);
  expect(next.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('Columns are one day, rows are the day after')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Sleep → Happiness next day/ })).toBeTruthy();
  expect(corrHashParts()).toEqual(['lag=1']);
});

test('the compare chart opens a pair on the same day', () => {
  startCorr({ view: 'stats', lag: '1' });
  draw();
  act(() => openPair(id('happy'), id('energy')));
  expect(getCorr()).toEqual({ pair: [id('happy'), id('energy')], lag: 0 });
  expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe('Happiness × Energy');
});

test('with too few days one line says how many are missing; the next day keeps the way back to the same day', () => {
  const { container } = render(<CorrelationsPanel from={FROM} to="2026-11-05" version={1} />);
  expect(container.textContent).toBe(
    'How your metrics move together needs 3 more days in this range with two metrics logged.',
  );
  act(() => chooseLag(1));
  expect(document.getElementById('corr-findings')?.childElementCount).toBe(0);
  expect(detail().textContent).toBe(
    'Correlations need at least 7 days where both metrics are logged. Keep logging, or pick a longer range such as "All".',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Same day' }));
  expect(container.textContent).toMatch(/^How your metrics move together needs/);
});

test('with fewer than two metrics one line says it needs two', () => {
  for (const metrics of [[], TEST_METRICS.slice(0, 1)]) {
    seedStore({ defs: { categories: [['body', 'Body']], metrics }, log: corrLog().log });
    const { container, unmount } = render(<CorrelationsPanel from={FROM} to={TO} version={1} />);
    expect(container.textContent).toBe('How your metrics move together needs two metrics or more.');
    unmount();
  }
});
