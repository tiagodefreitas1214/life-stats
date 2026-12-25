// @vitest-environment jsdom
// How your metrics move together, as the user meets it: the links of all the metrics or of one, a pair picked from them,
// from the two lists or from the grid, Same day / Next day, the pair explained with its chart, and a pair opened from the
// compare chart.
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

const list = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const chosen = () => ['First metric', 'Second metric'].map((x) => list(x).selectedOptions[0]?.textContent);

test('the links come by direction, each a sentence with its strength, and the clearest pair is explained', () => {
  draw();
  const together = screen.getByRole('region', { name: 'Move together' });
  const link = within(together).getByRole('button', { name: /^More Sleep, more Happiness/ });
  expect(link.textContent).toBe('More Sleep, more HappinessVery strong');
  expect(link.querySelectorAll('.lk-strength [data-full]')).toHaveLength(4);
  const opposite = screen.getByRole('region', { name: 'Move opposite' });
  expect(within(opposite).getByRole('button', { name: /^More Sleep, less Energy/ })).toBeTruthy();
  expect(document.querySelectorAll('.lk-group [aria-pressed="true"]')).toHaveLength(1);
  expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toMatch(/ × /);
  expect(within(detail()).getByRole('img', { name: /^r = / })).toBeTruthy(); // the gauge
  expect(detail().textContent).toContain('Correlation is not causation.');
});

test('a finding picks its pair, explains it with a scatter, and goes into the address', () => {
  draw();
  const finding = screen.getByRole('button', { name: /^More Sleep, more Happiness/ });
  fireEvent.click(finding);
  expect(finding.getAttribute('aria-pressed')).toBe('true');
  expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe('Sleep × Happiness');
  expect(within(detail()).getByRole('img', { name: 'Happiness against Sleep, one dot per day' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'What it could mean' })).toBeTruthy();
  expect(corrHashParts()).toEqual(['pair=' + id('sleep') + ',' + id('happy')]);
  expect(saveHash).toHaveBeenCalled();
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  expect(chosen()).toEqual(['Sleep', 'Happiness']);
});

test('the links of one metric alone, with it second; the pair explained stays', () => {
  draw();
  const before = chosen();
  fireEvent.change(list('Links of'), { target: { value: id('happy') } });
  const links = [...document.querySelectorAll('.lk-group .item-row')].map((b) => b.textContent!);
  expect(links.length).toBeGreaterThan(1);
  expect(links.every((x) => /Happiness/.test(x))).toBe(true);
  expect(chosen()).toEqual(before);
  // One with nothing logged has none, and says so; "all metrics" brings the rest back.
  fireEvent.change(list('Links of'), { target: { value: id('screen') } });
  expect(document.getElementById('corr-findings')!.textContent).toContain(
    'Screen time doesn’t have 7 days logged together with any other metric in this range.',
  );
  fireEvent.change(list('Links of'), { target: { value: '' } });
  expect(screen.getByRole('region', { name: 'Move together' })).toBeTruthy();
});

test('any two metrics are chosen from their lists, in either order, and a button swaps them', () => {
  draw();
  fireEvent.change(list('First metric'), { target: { value: id('gym') } });
  fireEvent.change(list('Second metric'), { target: { value: id('happy') } });
  expect(getCorr().pair).toEqual([id('gym'), id('happy')]);
  fireEvent.click(screen.getByRole('button', { name: 'Swap the two metrics' }));
  expect(getCorr().pair).toEqual([id('happy'), id('gym')]);
  expect(chosen()).toEqual(['Happiness', 'Gym']);
});

test('the same metric twice: said in words on the same day, and a pair like any other the next day', () => {
  startCorr({ view: 'stats', pair: id('sleep') + ',' + id('sleep') });
  draw();
  expect(detail().textContent).toBe(
    'Sleep is chosen twice. Choose another metric, or “Next day” to see whether one day goes with the day after.',
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Swap the two metrics' }).disabled).toBe(true);
  act(() => chooseLag(1));
  expect(within(detail()).getByRole('img', { name: /^r = / })).toBeTruthy();
});

test('a square of the grid picks its pair; a yes/no habit is drawn as rows of dots', () => {
  draw();
  expect(document.querySelector('.corrcell')).toBeNull(); // drawn once it is opened: many metrics are many squares
  openGrid();
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Gym: / }));
  expect(getCorr().pair).toEqual([id('gym'), id('sleep')]); // a yes or no comes first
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
  fireEvent.click(screen.getByRole('radio', { name: 'Next day' }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Next day' }).checked).toBe(true);
  expect(screen.getByText('Columns are one day, rows are the day after')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^More Sleep, less Happiness the next day/ })).toBeTruthy();
  expect(corrHashParts()).toEqual(['lag=1']);
});

test('the compare chart opens a pair on the same day', () => {
  startCorr({ view: 'stats', lag: '1' });
  draw();
  act(() => openPair(id('happy'), id('energy')));
  expect(getCorr()).toEqual({ pair: [id('happy'), id('energy')], lag: 0, only: null });
  expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe('Happiness × Energy');
});

test('with too few days one line says how many are missing; the next day keeps the way back to the same day', () => {
  const { container } = render(<CorrelationsPanel from={FROM} to="2026-11-05" version={1} />);
  expect(container.textContent).toBe('How your metrics move together needs 3 more days with two metrics logged.');
  act(() => chooseLag(1));
  expect(document.getElementById('corr-findings')!.textContent).toContain(
    'Two metrics need at least 7 days with both logged. Keep logging, or pick a longer range.',
  );
  // Two can be chosen already, one after the other: what they need is said for them.
  expect(document.getElementById('corr-detail')).toBeNull();
  fireEvent.change(list('First metric'), { target: { value: id('sleep') } });
  expect(getCorr().pair).toBeNull();
  fireEvent.change(list('Second metric'), { target: { value: id('happy') } });
  expect(detail().textContent).toContain('Only 3 days with both logged in this range.');
  startCorr({ view: 'stats', lag: '1' });
  fireEvent.click(screen.getByRole('radio', { name: 'Same day' }));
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
