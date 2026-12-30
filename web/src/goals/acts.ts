// What can be done with a year goal (docs/specs/design/goals.md, "Changing a goal, and its end"), by its group: the one place that
// decides it, wherever its menu opens.
import type { Group } from './groups';

export type GoalAct = 'edit' | 'history' | 'abandon' | 'take_up' | 'delete';

const ACTS: Readonly<Record<Group, readonly GoalAct[]>> = {
  active: ['edit', 'history', 'abandon'],
  out_of_time: ['edit', 'history', 'abandon'],
  reached: ['edit', 'history', 'delete'],
  abandoned: ['take_up', 'history', 'delete'],
};

/** All that a goal's menu offers, in its order. */
export const actsOf = (group: Group): readonly GoalAct[] => ACTS[group];

/** What stands beside the menu where the goal is open, as buttons: what is done most with it. */
const NEAR: Readonly<Record<Group, readonly GoalAct[]>> = {
  active: ['edit'],
  out_of_time: ['edit'],
  reached: ['edit'],
  abandoned: ['take_up', 'delete'],
};
export const nearActs = (group: Group): readonly GoalAct[] => NEAR[group];

/** What ends the card that edits a goal: the rest of its menu, so that nothing is only behind a "⋯". */
export const actsUnder = (group: Group): readonly GoalAct[] => ACTS[group].filter((act) => act !== 'edit');
