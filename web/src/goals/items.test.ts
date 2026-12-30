// The checklist on a goal's card: each line of its table in docs/specs/design/goals.md ("A checklist"), in the order of the
// alphabet, and what is left when only some of the items are asked for.
import { expect, test } from 'vitest';
import { yearGoal } from '../testing/yearGoals';
import { inTwoParts, itemsOnCard } from './items';

const NAMES = ['Oslo', 'Faro', 'Évora', 'Braga', 'Dublin', 'Cork', 'Aveiro', 'Gijón'];
/** So many items, the first `done` of the list ticked. */
const list = (all: number, done: number, target: number | null = null) =>
  yearGoal(
    'checklist',
    { target },
    NAMES.slice(0, all).map((name, i) => [name, i < done ? '2027-02-01' : null] as const),
  );
const shown = (def: ReturnType<typeof list>) => {
  const { first, done, rest } = itemsOnCard(def, 'es');
  return { first: first.map((i) => i.name), done: done.map((i) => i.name), rest };
};

test.each([
  ['more than five to go', list(8, 0), ['Aveiro', 'Braga', 'Cork', 'Dublin', 'Évora'], { is: 'all', count: 8 }],
  ['more than five to go, some done', list(8, 1), ['Aveiro', 'Braga', 'Cork', 'Dublin', 'Évora'], { is: 'all', count: 8 }], // prettier-ignore
  ['five or fewer to go, some done', list(8, 3), ['Aveiro', 'Braga', 'Cork', 'Dublin', 'Gijón'], { is: 'done', count: 3 }], // prettier-ignore
  ['one to go', list(4, 3), ['Braga'], { is: 'done', count: 3 }],
  ['five or fewer to go, none done', list(5, 0), ['Braga', 'Dublin', 'Évora', 'Faro', 'Oslo'], null],
])('%s', (_, def, first, rest) => {
  expect(shown(def)).toEqual({ first, done: [], rest });
});

test('with nothing left, the names of what is done, and the way to it', () => {
  expect(shown(list(3, 3))).toEqual({ first: [], done: ['Évora', 'Faro', 'Oslo'], rest: { is: 'done', count: 3 } });
});

test('with five of these eight, how many are still asked for, and the rest can go on being ticked', () => {
  const card = (done: number) => {
    const { left, toGo } = itemsOnCard(list(8, done, 5), 'es');
    return { left, toGo };
  };
  expect(card(0)).toEqual({ left: 5, toGo: 8 });
  expect(card(3)).toEqual({ left: 2, toGo: 5 });
  expect(card(5)).toEqual({ left: 0, toGo: 3 });
  expect(card(6)).toEqual({ left: 0, toGo: 2 });
});

test('in two parts, a deleted item in neither and one ticked outside the term still to go', () => {
  const def = list(4, 2);
  def.items[1]!.done_on = '2026-12-31';
  def.items[3]!.deleted_at = '2027-01-02T08:00:00.000Z';
  const { toGo, done } = inTwoParts(def, 'es');
  expect([toGo.map((i) => i.name), done.map((i) => i.name)]).toEqual([['Évora', 'Faro'], ['Oslo']]);
});
