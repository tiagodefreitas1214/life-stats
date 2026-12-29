// @vitest-environment jsdom
// The chosen pair, drawn for every kind of metric on each side, in its three drawings, on the same day and the next, in
// both languages: nothing may throw, no number may be missing from a sentence, and every place can be read. Then the
// lines over time, whose places are averages of a week, or a metric's own days when it is logged too seldom for that.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFS, groupedDefs } from '../data';
import { seeded } from '../demo/random';
import { setLanguage } from '../i18n';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { extremes } from '../testing/extremes';
import { logged, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn } from '../testing/metric';
import { listDays } from '../util';
import { KINDS, shownAt } from './fixtures';
import { PairDetail } from './PairDetail';
import { columnsOf, pairFacts, type Pair } from './pairs';
import { linesOf, type View } from './PairViews';

// Every pair of metrics is drawn twice: seconds alone, and past a minute when every core is busy with another file.
vi.setConfig({ testTimeout: 240_000 });

const FROM = '2026-11-02';
const TO = '2026-12-31'; // sixty days
const DAYS = listDays(FROM, TO);
const WRONG = /NaN|Infinity|undefined|null|\[object|\{\{|corr\./;

beforeEach(() => fakeToday(TO));
afterEach(() => setLanguage('en'));

/** Every metric in use on the last day, as the panel lists them. */
const everyOne = (): Shown[] =>
  groupedDefs()
    .flatMap((g) => g.metrics)
    .map((def) => shownOf(def, TO))
    .filter((s): s is Shown => s !== null);

/** Days of every kind in `KINDS`, with `less` of them (0 to 1) left out by chance. */
function seedKinds(less = 0.1) {
  const { next: random } = seeded(11);
  const any = (n: number) => Math.floor(random() * n);
  seedStore({
    defs: KINDS,
    log: DAYS.map((day, i) => {
      const all: Record<string, number | string> = {
        coffee: any(4),
        sleep: 5 + any(17) / 4,
        energy: any(11),
        focus: any(4),
        stress: ['Low', 'Medium', 'High'][any(3)]!,
        gym: any(2),
        alcohol: any(5) ? 0 : 1,
        place: any(2),
      };
      if (i % 5 === 0) all.weight = 70 + any(40) / 10; // a day in five
      return logged(day, Object.fromEntries(Object.entries(all).filter(() => random() >= less)));
    }),
  });
}

/** As the panel has it: over all the days, with the drawing chosen kept above it. */
function Detail({ pair, lag = 0 }: { pair: Pair; lag?: number }) {
  const [view, setView] = useState<View>('average');
  return <PairDetail pair={pair} cols={columnsOf(DAYS)} lag={lag} view={view} onView={setView} onBoth={vi.fn()} />;
}

/** Draws a pair in each of its drawings, reading every place of each; what the page said of it. */
function readAll(a: Shown, b: Shown, lag: number): string {
  const { container, unmount } = render(<Detail pair={{ a, b }} lag={lag} />);
  const pair = `${a.name} × ${b.name}, ${lag}`;
  let said = '';
  const read = () => {
    const chart = within(container).queryByRole('slider');
    if (chart) {
      act(() => chart.focus());
      fireEvent.keyDown(chart, { key: 'Home' });
      const places = Number(chart.getAttribute('aria-valuemax')) + 1;
      for (let i = 0; i < Math.min(places, 12); i++) {
        expect(chart.getAttribute('aria-valuetext'), pair).toBeTruthy();
        said += chart.getAttribute('aria-valuetext');
        fireEvent.keyDown(chart, { key: 'ArrowRight' });
      }
    }
    said += container.textContent;
    for (const el of container.querySelectorAll('svg *'))
      for (const x of el.attributes) expect(x.value, `${pair}: ${el.tagName} ${x.name}`).not.toMatch(/NaN|Infinity/);
  };
  read();
  for (const radio of within(container).queryAllByRole('radio').slice(1)) {
    fireEvent.click(radio);
    read();
  }
  expect(said, pair).not.toMatch(WRONG);
  unmount();
  return said;
}

test.each(['en', 'es'] as const)('every kind of metric with every other, the same day and the next, in %s', (lang) => {
  seedKinds();
  setLanguage(lang);
  const ms = everyOne();
  expect(ms).toHaveLength(KINDS.metrics.length);
  for (const [i, a] of ms.entries())
    for (const [j, b] of ms.entries()) {
      // Half of them in each language: every kind on each side, on both days, in both.
      const lag = a === b ? 1 : (i + j + (lang === 'en' ? 0 : 1)) % 2;
      const said = readAll(a, b, lag);
      // Weighed every five days, it has no day after it to compare.
      if (a !== b) for (const { name } of [a, b]) expect(said, `${a.name} × ${b.name}, ${lag}`).toContain(name);
    }
});

test('at the limits of what the app allows, every pair is said and drawn', () => {
  const all = extremes(TO, 59);
  seedMetrics(
    all.map((x) => x.m),
    DAYS.map((day) =>
      loggedOn(
        day,
        ...all.flatMap(({ m, log }): Parameters<typeof loggedOn>[1][] => {
          const entry = log.get(day);
          const value = entry && 'value' in entry ? entry.value : null;
          return value ? [[m, value]] : [];
        }),
      ),
    ),
  );
  const ms = everyOne();
  expect(ms).toHaveLength(DEFS!.metrics.length);
  // Each with a few others: all of them against all is the same few kinds many times.
  for (const [i, a] of ms.entries())
    for (const step of [1, 4, 7]) readAll(a, ms[(i + step) % ms.length]!, step === 4 ? 1 : 0);
});

test('with two to six days both logged the sentence says how many are needed, over their dots', () => {
  seedStore({ defs: KINDS, log: DAYS.slice(0, 3).map((day, i) => logged(day, { sleep: 6 + i, energy: 5 })) });
  render(<Detail pair={{ a: shownAt('sleep'), b: shownAt('energy') }} />);
  expect(screen.getByRole('heading').textContent).toMatch(/^Only 3 days with both logged/);
  expect(document.querySelector('.pr-dots')!.getAttribute('d')!.match(/M/g)).toHaveLength(3);
  expect(document.querySelector('.pr-halves, .pr-sure')).toBeNull();
});

const linesFor = (x: string, y: string, places?: number) => {
  const cols = columnsOf(DAYS);
  return linesOf(pairFacts({ a: shownAt(x), b: shownAt(y) }, cols, 0), cols, places);
};

test('over time: weekly averages, thinned to the room there is, the last day always one of them', () => {
  seedKinds(0);
  const all = linesFor('sleep', 'gym')!;
  expect(all.days.at(-1)).toBe(TO);
  expect(all.days.length).toBeGreaterThan(50);
  expect(all.lines.map((x) => x.own)).toEqual([false, false]);
  expect(all.lines[1].at.every((v) => v === null || (v >= 0 && v <= 1))).toBe(true); // a share of the days
  const few = linesFor('sleep', 'gym', 20)!;
  expect(few.days.length).toBeLessThanOrEqual(20);
  expect(few.days.at(-1)).toBe(TO);
  // Fewer places, the same numbers.
  for (const [i, day] of few.days.entries()) expect(few.lines[0].at[i]).toBe(all.lines[0].at[all.days.indexOf(day)]);
});

test('over time: a metric logged one day in five is its own days, each kept however few places there are', () => {
  seedKinds(0);
  const { lines } = linesFor('sleep', 'weight')!;
  expect(lines.map((x) => x.own)).toEqual([false, true]);
  const logs = DAYS.filter((_, i) => i % 5 === 0).length;
  expect(lines[1].at.filter((v) => v !== null)).toHaveLength(logs);
  expect(linesFor('sleep', 'weight', 20)!.lines[1].at.filter((v) => v !== null)).toHaveLength(logs);
});

test('over time: with no two places of either, one line says what it needs', () => {
  seedStore({
    defs: KINDS,
    log: DAYS.slice(0, 20).flatMap((day, i) => (i % 3 ? [] : [logged(day, { gym: i % 2, sleep: 6 + (i % 4) })])),
  });
  expect(linesFor('sleep', 'gym')).toBeNull();
  render(<Detail pair={{ a: shownAt('sleep'), b: shownAt('gym') }} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Over time' }));
  expect(screen.getByText(/^Not enough days close together yet/)).toBeTruthy();
});
