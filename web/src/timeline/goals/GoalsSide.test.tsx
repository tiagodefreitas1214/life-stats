// @vitest-environment jsdom
// The goals side of Timeline as the user sees it: the switch and the address, the active ones as cards in their order, the
// other three groups, the tags, the search, and with nothing to show. What each sentence says is tested in say.test.ts.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { putYearGoal, setYearGoals, yearGoals } from '../../data';
import type { YearGoalDef } from '../../goals/defs';
import { setLanguage } from '../../i18n';
import type { YearGoalKind, YearGoalRow } from '../../model/types';
import { registerNav } from '../../nav';
import type { YearGoal } from '../../repository/types';
import { fakeToday } from '../../testing/clock';
import { seedStore } from '../../testing/fixtures';
import { goalRows, yearGoal } from '../../testing/yearGoals';
import { startTimeline, timelineHashParts } from '../side';
import { TimelineView } from '../TimelineView';

const next = goalRows();
type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, name: string, over: Partial<YearGoalRow> = {}, written: Written = []) =>
  yearGoal(kind, { name, ...over }, written, next);
const over = { last_day: '2027-06-30' };
const GOALS = (): [YearGoalDef, string | null][] => [
  [goal('sum', 'Read 12 books', { target: 12, unit: 'books', icon: 'book-open' }, [['2027-02-01', 7]]), 'reading'],
  [goal('sum', 'Save up', { target: 5000, unit: '€', last_day: null, color: 'pink' }, [['2027-02-01', 2150]]), 'money'],
  [
    goal('value', 'Weigh 75 kg', { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 }, [['2027-07-10', 77.6]]), // prettier-ignore
    'body',
  ],
  [
    goal('average', 'End the course with 8', { target: 8, direction: 'up', decimals: 1, last_day: '2027-12-20' }, [
      ['2027-02-01', 8.5],
      ['2027-03-01', 7.4],
      ['2027-04-01', 8.7],
    ]),
    null,
  ],
  [
    goal('checklist', 'See 3 places', {}, [
      ['Kyoto', '2027-03-01'],
      ['Oslo', null],
      ['Fès', null],
    ]),
    'travel',
  ],
  [goal('once', 'Run a marathon', { last_day: null }), 'sport'],
  [goal('sum', 'Visit 10 museums', { target: 10, ...over }, [['2027-02-01', 8]]), 'art'],
  [goal('once', 'Learn to cook', over), 'food'],
  [goal('once', 'Get the licence', { done_on: '2027-07-03', done_words: 'At the first go' }), null],
  [goal('sum', 'Run 300 km', { target: 300, unit: 'km' }, [['2027-05-22', 340]]), 'sport'],
  [goal('once', 'Finish the book', { done_on: '2027-03-09' }), 'reading'],
  [goal('once', 'Paint the kitchen', { first_day: '2026-01-01', done_on: '2026-11-02' }), 'home'],
  [goal('sum', 'Learn 1,000 words', { target: 1000, abandoned_on: '2027-03-04' }, [['2027-02-01', 65]]), 'languages'],
];

function seed(list: [YearGoalDef, string | null][]) {
  seedStore();
  setYearGoals({ goals: list.map(([def, tag]): YearGoal => ({ ...def, tag })), deleted: [] });
}

beforeEach(() => {
  fakeToday('2027-07-17');
  window.matchMedia = vi.fn((query: string) => ({ matches: query.includes('min-width') }) as MediaQueryList);
  registerNav({ showView: () => {}, saveHash: () => {} });
  startTimeline({ view: 'timeline', side: 'goals' });
  seed(GOALS());
});

const names = (css: string) => [...document.querySelectorAll(css + ' .goal-name')].map((n) => n.textContent);
const card = (name: string) => screen.getByRole('heading', { name, level: 4 }).closest('article')!;
const said = (name: string) =>
  [...card(name).querySelectorAll('p')].map((p) => p.textContent!.replace(/\s+/g, ' ').trim());
const group = (name: string) => screen.getByRole('heading', { name, level: 3 }).closest('section')!;
const rows = (name: string) =>
  [...group(name).querySelectorAll('.goal-row')].map((r) => [...r.querySelectorAll('.goal-name, .hint')].map((x) => x.textContent)); // prettier-ignore
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const status = () => screen.getByRole('status').textContent;

test('the switch goes between the two sides, each with its own title for the search, and the address follows', () => {
  const save = vi.fn();
  registerNav({ showView: () => {}, saveHash: save });
  startTimeline({ view: 'timeline' });
  render(<TimelineView open />);
  const side = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
  expect([side('Events').checked, side('Goals').checked, timelineHashParts()]).toEqual([true, false, []]);
  expect(document.querySelector('.goal')).toBeNull(); // not drawn until they are looked at
  fireEvent.click(side('Goals'));
  expect(timelineHashParts()).toEqual(['side=goals']);
  expect(save).toHaveBeenCalledTimes(1);
  expect(card('Read 12 books').closest('[hidden]')).toBeNull();
  expect(screen.getByRole('button', { name: 'Search goals' })).toBeTruthy();
  fireEvent.click(side('Events'));
  expect(card.bind(null, 'Read 12 books')).toThrow(); // hidden, so no role finds it
  expect(timelineHashParts()).toEqual([]);
  act(() => startTimeline({ view: 'timeline', side: 'something else' }));
  expect(side('Events').checked).toBe(true);
});

test('the active ones are cards, the nearest last day first, each with what it says from the top', () => {
  render(<TimelineView open />);
  expect(names('.goal-cards')).toEqual([
    'End the course with 8',
    'Read 12 books',
    'Weigh 75 kg',
    'See 3 places',
    'Save up',
    'Run a marathon',
  ]);
  expect(group('Active').querySelector('.hint')!.textContent).toBe('6 goals · 4 going well');
  expect(said('Read 12 books')).toEqual(['7 of 12 books', 'Going well · 1 a month', 'Until 31 Dec']);
  expect(said('Save up')).toEqual(['2,150 € of 5,000 €', '43%, at your own pace', 'Until I reach it']);
  expect(said('Weigh 75 kg')).toEqual(['77.6 kg 2.6 kg to go', 'Going well · written on 10 July', 'Until 31 Dec']);
  expect(said('End the course with 8')).toEqual([
    '8.2 on average, 3 results',
    'On target for now · decided on the last day',
    'Until 20 Dec',
  ]);
  expect(said('Run a marathon')).toEqual(['Not yet', 'Mark it the day you do it', 'Until I reach it']);
  expect(card('Read 12 books').querySelector('.goal-tag')!.textContent).toBe('Reading');
  expect(card('End the course with 8').querySelector('.goal-tag')).toBeNull();
});

test('each kind has its drawing, and done or not has none', () => {
  render(<TimelineView open />);
  const drawn = (name: string, css: string) => card(name).querySelectorAll(css).length;
  expect([drawn('Read 12 books', '.is-done'), drawn('Read 12 books', '.goal-pieces > *')]).toEqual([7, 12]);
  expect([drawn('Save up', '.goal-fill'), drawn('Save up', '.goal-mark')]).toEqual([1, 0]); // nothing judges it
  expect(drawn('Weigh 75 kg', '.goal-point')).toBe(1);
  expect(card('Weigh 75 kg').querySelector('.goal-ends')!.textContent).toBe('82 kg75 kg');
  expect([drawn('End the course with 8', '.goal-dot'), drawn('End the course with 8', '.goal-mark')]).toEqual([3, 1]);
  expect(card('End the course with 8').querySelector('.goal-asked')!.textContent).toBe('goal 8');
  expect(drawn('Run a marathon', '[class^="goal-bar"], [class^="goal-pieces"], [class^="goal-line"]')).toBe(0);
});

test('its colour is its own, else its tag’s, else grey; with no icon of its own it has the sign of every goal', () => {
  render(<TimelineView open />);
  const color = (name: string) => (card(name).querySelector('.goal-icon') as HTMLElement).style.getPropertyValue('--tag'); // prettier-ignore
  expect([color('Save up'), color('Read 12 books'), color('End the course with 8')]).toEqual([
    'var(--color-pink)',
    'var(--color-violet)',
    'var(--quiet)',
  ]);
  expect(card('Save up').querySelector('.goal-icon [data-icon="flag"]')).toBeTruthy();
  expect(card('Read 12 books').querySelector('.goal-icon [data-icon="flag"]')).toBeNull();
});

test('out of time, reached by year with the last three in view, and abandoned folded to one line', () => {
  render(<TimelineView open />);
  expect(rows('Out of time')).toEqual([
    ['Visit 10 museums', 'Got to 8 of 10 · ended on 30 June'],
    ['Learn to cook', 'Ended on 30 June. Did you do it?'],
  ]);
  expect(rows('Reached')).toEqual([
    ['Get the licence', 'At the first go', '3 Jul'],
    ['Run 300 km', '340 of 300 km', '22 May'],
    ['Finish the book', '9 Mar'],
  ]);
  const years = () => within(group('Reached')).getAllByRole('heading', { level: 4 }).map((h) => h.textContent); // prettier-ignore
  expect(years()).toEqual(['2027 3 goals']);
  expect(within(group('Reached')).getByText('4 in all')).toBeTruthy();
  press('See all 4');
  expect(years()).toEqual(['2027 3 goals', '2026 1 goal']);
  expect(names('.is-reached')).toHaveLength(4);
  press('See fewer');
  expect(names('.is-reached')).toHaveLength(3);

  const abandoned = screen.getByRole('button', { name: /^Abandoned/ });
  expect(abandoned.getAttribute('aria-expanded')).toBe('false');
  expect(rows('Abandoned')).toEqual([]);
  fireEvent.click(abandoned);
  expect(rows('Abandoned')).toEqual([['Learn 1,000 words', 'Got to 65 of 1,000 · abandoned on 4 March']]);
});

test('a group with nothing in it isn’t there, and three reached ones need no “See all”', () => {
  seed(GOALS().slice(8, 11));
  render(<TimelineView open />);
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Reached']);
  expect(screen.queryByRole('button', { name: /^See all/ })).toBeNull();
  expect(screen.getByText('You have no active goals right now.')).toBeTruthy();
});

test('the tags of the goals and the search let some through, apart from those of the events', () => {
  render(<TimelineView open />);
  const tags = screen.getByRole('group', { name: 'Show goals with these tags' });
  expect(within(tags).getAllByRole('button').map((b) => b.textContent)).toEqual([
    'All', 'Sport', 'Body', 'Food', 'Languages', 'Reading', 'Money', 'Travel', 'Art', 'Home',
  ]); // prettier-ignore
  expect(status()).toBe('');
  press('Sport');
  expect(names('.ev-side')).toEqual(['Run a marathon', 'Run 300 km']);
  expect(status()).toBe('2 goals of 13');
  expect(group('Active').querySelector('.hint')!.textContent).toBe('1 goal');
  press('All');

  press('Search goals');
  const box = () => screen.getByRole('searchbox');
  expect(document.activeElement).toBe(box());
  const find = (words: string) => (fireEvent.change(box(), { target: { value: words } }), names('.ev-side'));
  expect(find('museums')).toEqual(['Visit 10 museums']);
  expect(find('FES')).toEqual(['See 3 places']); // an item, accents and capitals aside
  expect(find('first go')).toEqual(['Get the licence']); // the words of "I did it"
  expect(find('nothing like it')).toEqual([]);
  expect(screen.getByText('No goal matches the search or the tags.')).toBeTruthy();
  // The other side has its own search, and coming back to this one doesn't take the focus from the switch.
  fireEvent.click(screen.getByRole('radio', { name: 'Events' }));
  expect(screen.queryByRole('searchbox')).toBeNull();
  screen.getByRole('radio', { name: 'Goals' }).focus();
  fireEvent.click(screen.getByRole('radio', { name: 'Goals' }));
  expect((box() as HTMLInputElement).value).toBe('nothing like it');
  expect(document.activeElement).not.toBe(box());
  fireEvent.keyDown(box(), { key: 'Escape' });
  expect(names('.ev-side')).toHaveLength(11); // two of the 13 are behind their buttons
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search goals' }));
});

test('with no goal at all it asks where to, and nothing made up', () => {
  seed([]);
  render(<TimelineView open />);
  expect(screen.getByRole('heading', { name: 'Where do you want to get to?' })).toBeTruthy();
  expect(screen.queryByRole('group')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Search goals' })).toBeNull();
});

test('a goal that changes is drawn again, and the others aren’t; in Spanish everything is', () => {
  render(<TimelineView open />);
  const [first] = yearGoals();
  const other = card('Save up');
  const entry = yearGoal('sum', {}, [['2027-07-17', 1]]).entries[0]!;
  act(() => putYearGoal({ ...first!, entries: [...first!.entries, { ...entry, goal_id: first!.goal.id }] }));
  expect(said('Read 12 books')[0]).toBe('8 of 12 books');
  expect(card('Save up')).toBe(other);
  act(() => setLanguage('es'));
  expect(said('Read 12 books')).toEqual(['8 de 12 books', 'Va bien · quedan 4 y 5 meses y medio', 'Hasta el 31 dic']);
  expect(group('Logradas')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Todas' })).toBeTruthy();
});

test('while another section is open the goals stay as they were drawn, and are right when it opens again', () => {
  const view = render(<TimelineView open />);
  view.rerender(<TimelineView open={false} />);
  act(() => setYearGoals({ goals: yearGoals().slice(0, 1), deleted: [] }));
  expect(names('.goal-cards')).toHaveLength(6);
  view.rerender(<TimelineView open />);
  expect(names('.goal-cards')).toEqual(['Read 12 books']);
  cleanup();
});

test('on a phone the heading only says how many there are', () => {
  window.matchMedia = vi.fn((query: string) => ({ matches: query.includes('max-width') }) as MediaQueryList);
  render(<TimelineView open />);
  expect(group('Active').querySelector('.hint')!.textContent).toBe('6 goals');
});
