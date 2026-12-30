// What a goal's menu offers in each group, and that nothing of it is only there.
import { expect, test } from 'vitest';
import { actsOf, actsOnLine, actsUnder, nearActs } from './acts';
import { GROUPS } from './groups';

test('each group offers what can be done with its goals, in one order', () => {
  expect(Object.fromEntries(GROUPS.map((g) => [g, actsOf(g, true)]))).toEqual({
    active: ['edit', 'history', 'abandon'],
    out_of_time: ['edit', 'more_time', 'again', 'history', 'abandon'],
    reached: ['see_event', 'again', 'edit', 'history', 'delete'],
    abandoned: ['take_up', 'history', 'delete'],
  });
});

test('a reached goal without an event on the Timeline doesn’t offer to go to it', () => {
  expect(actsOf('reached', false)).toEqual(['again', 'edit', 'history', 'delete']);
});

test('all of it is somewhere in view too: beside the menu of the goal, open, or under its edit card', () => {
  for (const group of GROUPS) {
    const near = nearActs(group);
    const inView = [...near, ...(near.includes('edit') ? actsUnder(group, true) : [])];
    expect(actsOf(group, true).filter((act) => act !== 'history' && !inView.includes(act))).toEqual([]);
    expect(near.every((act) => actsOf(group, true).includes(act))).toBe(true);
    expect(new Set(inView).size, 'once each').toBe(inView.length);
  }
});

test('out of time, a line has more time and doing it again; one of yes or no asks whether it was done', () => {
  expect(actsOnLine(false)).toEqual(['more_time', 'again']);
  expect(actsOnLine(true)).toEqual(['did_it', 'more_time']);
});
