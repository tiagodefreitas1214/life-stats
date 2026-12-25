// @vitest-environment jsdom
// How your metrics move together, as the user meets it: the links of all the metrics or of one, a pair picked from them,
// from the two lists or from the grid, Same day / Next day, the pair said, compared in two groups and drawn three
// ways, both opened in the main chart, and a pair opened from there.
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
const onBoth = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  seedStore(corrLog());
  startCorr({ view: 'stats' });
  registerNav({ showView: vi.fn(), saveHash });
});

const draw = () => render(<CorrelationsPanel from={FROM} to={TO} version={1} onBoth={onBoth} />);
const detail = () => document.getElementById('corr-detail')!;
/** What the pair's days say, the sentence at the top. */
const said = () => within(detail()).getByRole('heading', { level: 3 }).textContent;
/** The two groups of days and the difference between them, each in one string. */
const halves = () => [...detail().querySelectorAll('.pr-half, .pr-gap')].map((x) => x.textContent);
const drawing = () => within(detail()).getByRole('slider');
const way = (name: string) => within(detail()).getByRole<HTMLInputElement>('radio', { name });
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
  expect(said()).toBe('More Sleep, more Happiness.');
  expect(halves()).toHaveLength(3);
  expect(detail().textContent).toContain('How sure is this? Fairly consistent. Based on 21 days with both logged.');
  expect(detail().textContent).toContain('never proof that one causes the other');
});

test('a finding picks its pair, explains it in words and two groups, and goes into the address', () => {
  draw();
  const finding = screen.getByRole('button', { name: /^More Sleep, more Happiness/ });
  fireEvent.click(finding);
  expect(finding.getAttribute('aria-pressed')).toBe('true');
  expect(said()).toBe('More Sleep, more Happiness.');
  expect(halves()).toEqual([
    'Days with 8 h or more of Sleep8Happiness on average, 7 days',
    'Days with less Sleep6.5Happiness on average, 14 days',
    'Difference1.5 pointsmore',
  ]);
  expect(drawing().getAttribute('aria-label')).toBe('Happiness by Sleep, one group of days at a time');
  expect(screen.getByText('What it could mean').closest('details')!.open).toBe(false);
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
  expect(said()).toBe('More Sleep, less Sleep the next day.');
  // Beside itself in the main chart it would say nothing.
  expect(screen.queryByRole('button', { name: 'Open both in the main chart' })).toBeNull();
});

test('one drawing at a time, each with how to read it; the one chosen stays for the next pair', () => {
  draw();
  fireEvent.click(screen.getByRole('button', { name: /^More Sleep, more Happiness/ }));
  expect(way('Average').checked).toBe(true);
  expect(detail().querySelector('.pr-dots')!.getAttribute('d')).toBe('');
  fireEvent.click(way('Each day'));
  expect(detail().textContent).toContain('A dot for each day. The line is the average.');
  expect(detail().querySelector('.pr-dots')!.getAttribute('d')!.match(/M/g)).toHaveLength(21); // a dot for each day
  fireEvent.click(screen.getByRole('button', { name: /^More Sleep, less Energy/ }));
  expect(way('Each day').checked).toBe(true);
  fireEvent.click(way('Over time'));
  expect(detail().textContent).toContain('The average of the last 7 days of each metric. Each has its own scale.');
  expect(drawing().getAttribute('aria-label')).toBe('Sleep and Energy over time, one place at a time');
});

test('a button shows both in the main chart, the first one first', () => {
  draw();
  fireEvent.click(screen.getByRole('button', { name: /^More Sleep, more Happiness/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Open both in the main chart' }));
  expect(onBoth).toHaveBeenCalledWith(id('sleep'), id('happy'));
});

test('a square of the grid picks its pair, in its own order; a yes or no has a column for each answer', () => {
  draw();
  expect(document.querySelector('.corrcell')).toBeNull(); // drawn once it is opened: many metrics are many squares
  openGrid();
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Gym: / }));
  expect(getCorr().pair).toEqual([id('gym'), id('sleep')]); // a yes or no comes first
  expect(halves()[0]).toBe('Days with Gym7 hSleep on average, 11 days');
  expect([...detail().querySelectorAll('.pr-under > div')].map((x) => x.textContent)).toEqual([
    'Without Gym',
    'With Gym',
  ]);
});

test('a pair that never changed, or with too few days, says so', () => {
  draw();
  openGrid();
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Coffee: / }));
  expect(said()).toBe('Coffee was the same on every one of these days, so there is nothing to compare yet.');
  // The days there are can still be seen; nothing is compared, and there is no drawing to choose.
  expect(halves()).toEqual([]);
  expect(within(detail()).queryByRole('radio')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Sleep × Screen time: / }));
  expect(said()).toBe('Only 0 days with both logged in this range. At least 7 are needed before this means anything.');
  expect(within(detail()).queryByRole('slider')).toBeNull();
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
  expect(said()).toBe('More Happiness, less Energy.');
});

test('with too few days one line says how many are missing; the next day keeps the way back to the same day', () => {
  const { container } = render(<CorrelationsPanel from={FROM} to="2026-11-05" version={1} onBoth={onBoth} />);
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
  expect(said()).toBe('Only 3 days with both logged in this range. At least 7 are needed before this means anything.');
  startCorr({ view: 'stats', lag: '1' });
  fireEvent.click(screen.getByRole('radio', { name: 'Same day' }));
  expect(container.textContent).toMatch(/^How your metrics move together needs/);
});

test('with fewer than two metrics one line says it needs two', () => {
  for (const metrics of [[], TEST_METRICS.slice(0, 1)]) {
    seedStore({ defs: { categories: [['body', 'Body']], metrics }, log: corrLog().log });
    const { container, unmount } = render(<CorrelationsPanel from={FROM} to={TO} version={1} onBoth={onBoth} />);
    expect(container.textContent).toBe('How your metrics move together needs two metrics or more.');
    unmount();
  }
});
