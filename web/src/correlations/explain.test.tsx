// @vitest-environment jsdom
// What the "i" says of a pair: the drawing the page shows of it, for every kind of metric beside every other, in each of
// its three drawings, with many days, with few and with none.
import { cleanup, render } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { seeded } from '../demo/random';
import { fakeToday } from '../testing/clock';
import { logged, seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { explainPair } from './explain';
import { KINDS, shownAt } from './fixtures';
import { PairDetail } from './PairDetail';
import { columnsOf, pairFacts } from './pairs';
import { VIEWS } from './PairViews';

const FROM = '2026-11-02';
const TO = '2026-12-31';
const DAYS = listDays(FROM, TO);

beforeEach(() => fakeToday(TO));

function seedKinds(days: readonly string[]) {
  const random = seeded(5);
  const any = (n: number) => Math.floor(random.next() * n);
  seedStore({
    defs: KINDS,
    log: days.map((day) =>
      logged(day, {
        coffee: any(4),
        sleep: 5 + any(17) / 4,
        energy: any(11),
        focus: any(4),
        stress: ['Low', 'Medium', 'High'][any(3)]!,
        gym: any(2),
        alcohol: any(5) ? 0 : 1,
        place: any(2),
      }),
    ),
  });
}

const KEYS = ['coffee', 'sleep', 'energy', 'focus', 'stress', 'gym', 'alcohol', 'place'];
const paths = (selector: string) => [...document.querySelectorAll(selector)].map((x) => x.getAttribute('d')!);
const isDrawn = (selector: string) => paths(selector).some(Boolean);
/** The average of a group is a line across its column; the trend goes through all of them. */
const across = (d: string) => /^M[-\d.]+ [-\d.]+h/.test(d);
const hasTrend = () => paths('.is-pair path.curve').some((d) => d && !across(d));

/** What the page draws, in the words of its explanation. */
function drawn() {
  if (isDrawn('.pr-dots')) return hasTrend() ? 'days' : 'blocks';
  if (document.querySelector('.pr-under')) return 'sides';
  if (document.querySelector('.is-pair')) return 'groups' + (isDrawn('.is-pair path.spread') ? ' with a band' : '');
  return document.querySelector('.reading') ? 'two' : null;
}

function check(a: string, b: string, lag = 0) {
  const cols = columnsOf(DAYS);
  const first = shownAt(a);
  const pair = { a: first, b: a === b ? first : shownAt(b) };
  const f = pairFacts(pair, cols, lag);
  const kinds: (string | null)[] = [];
  for (const view of VIEWS) {
    render(<PairDetail pair={pair} cols={cols} lag={lag} view={view} onView={vi.fn()} onBoth={vi.fn()} />);
    const said = explainPair(f, cols, view);
    const band = said?.says.includes('halfOfDays') ? ' with a band' : '';
    expect([a, b, view, said && said.kind + band]).toEqual([a, b, view, drawn()]);
    // The line of the days is spoken of only where it is.
    expect(said?.says.includes('trend') ?? false).toBe(drawn() === 'days');
    if (said?.kind === 'blocks')
      expect(said.says.includes('shortLine')).toBe(paths('.is-pair path.curve').some(across));
    kinds.push(said?.kind ?? null);
    cleanup();
  }
  return kinds;
}

test('for every kind of metric with every other, it says the drawing there is', () => {
  seedKinds(DAYS);
  const kinds = KEYS.flatMap((a) => KEYS.filter((b) => b !== a).flatMap((b) => check(a, b)));
  expect(new Set(kinds)).toEqual(new Set(['days', 'blocks', 'sides', 'groups', 'two']));
}, 60_000);

test('with too few days for a link it is the days themselves, whatever is chosen; with none, nothing', () => {
  seedKinds(DAYS.slice(0, 3));
  expect(check('sleep', 'energy')).toEqual(['days', 'days', 'days']);
  expect(check('gym', 'energy')).toEqual(['blocks', 'blocks', 'blocks']);
  seedKinds([]);
  expect(check('sleep', 'energy')).toEqual([null, null, null]);
});

test('a metric beside itself has a drawing only on the next day', () => {
  seedKinds(DAYS);
  expect(check('sleep', 'sleep')).toEqual([null, null, null]);
  expect(check('sleep', 'sleep', 1)).toEqual(['groups', 'days', 'two']);
});
