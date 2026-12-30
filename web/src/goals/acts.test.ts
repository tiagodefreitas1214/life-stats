// What a goal's menu offers in each group, and that nothing of it is only there.
import { expect, test } from 'vitest';
import { actsOf, actsUnder, nearActs } from './acts';
import { GROUPS } from './groups';

test('each group offers what can be done with its goals, in one order', () => {
  expect(Object.fromEntries(GROUPS.map((g) => [g, actsOf(g)]))).toEqual({
    active: ['edit', 'history', 'abandon'],
    out_of_time: ['edit', 'history', 'abandon'],
    reached: ['edit', 'history', 'delete'],
    abandoned: ['take_up', 'history', 'delete'],
  });
});

test('all of it is somewhere in view too: beside the menu of the goal, open, or under its edit card', () => {
  for (const group of GROUPS) {
    const inView = [...nearActs(group), ...(nearActs(group).includes('edit') ? actsUnder(group) : [])];
    expect(actsOf(group).filter((act) => act !== 'history' && !inView.includes(act))).toEqual([]);
    expect(nearActs(group).every((act) => actsOf(group).includes(act))).toBe(true);
  }
});
