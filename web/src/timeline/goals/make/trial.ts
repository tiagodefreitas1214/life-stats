// The card of a goal being made, to be tried before it is saved (docs/specs/design/goals.md, "Making a goal"): the real card
// and the real session of writing in it, on made-up progress and a made-up day (goals/sample.ts). Each press runs the plan
// the Repository would save, and nothing is stored: it goes with the step.
import { sampleOf } from '../../../goals/sample';
import type { YearGoalDef } from '../../../goals/defs';
import { makeRows } from '../../../model/rows';
import type { Day } from '../../../model/types';
import { effectOfStep, planStep, totalUndo } from '../../../repository/yearGoalWriting';
import { yearGoalOf, type YearGoalWorld } from '../../../repository/yearGoals';
import type { YearGoal, YearGoalStep } from '../../../repository/types';
import { goalsSession, type GoalsSession, type GoalWriter } from '../session';

export interface Trial {
  /** The made-up today. */
  day: Day;
  /** The goal as it starts. */
  first: YearGoal;
  session: GoalsSession;
}

/** `made`: the goal as it would be saved; `onChange` is given it each time something is written in it. */
export function trialOf(made: YearGoalDef, today: Day, onChange: (goal: YearGoal) => void): Trial {
  let at = Date.now();
  const next = () => new Date((at += 1000)).toISOString(); // what is written last is the last
  // It makes no event, so nothing is asked about one, and its tag is the form's to say.
  const goal = { ...made.goal, on_timeline: 0 as const, tag_id: null };
  const sample = sampleOf({ ...made, goal }, today, makeRows('', next()));
  let def = sample.def;
  const world = (): YearGoalWorld => ({
    goals: [def.goal],
    entries: def.entries,
    items: def.items,
    changes: [],
    requests: [],
    events: [],
    tags: [],
    links: [],
    today: sample.day,
    now: next(),
    profileId: '',
    deviceId: '',
  });
  const { id } = goal;
  const now = () => yearGoalOf(world(), id);
  /** A step of the goal, as the Repository would write it. */
  const write = async (step: YearGoalStep): Promise<YearGoal> => {
    def = planStep(id, step, world()).next;
    return now();
  };
  const repository: GoalWriter = {
    addGoalEntry: async (_, entry) => {
      const goal = await write({ do: 'addEntry', entry });
      return { goal, entry: def.entries.at(-1)!.id };
    },
    editGoalEntry: (entryId, entry) => write({ do: 'editEntry', id: entryId, entry }),
    deleteGoalEntry: (entryId) => write({ do: 'deleteEntry', id: entryId }),
    restoreGoalEntry: (entryId) => write({ do: 'restoreEntry', id: entryId }),
    setGoalTotal: async (_, total) => {
      const was = def;
      const goal = await write({ do: 'setTotal', total });
      return { goal, undo: totalUndo(was, def) };
    },
    undoGoalTotal: (undo) => write({ do: 'undoTotal', undo }),
    tickGoalItem: (item, done) => write({ do: 'tick', item, done }),
    untickGoalItem: (item) => write({ do: 'untick', item }),
    finishYearGoal: (_, done) => write({ do: 'finish', done }),
    unfinishYearGoal: () => write({ do: 'unfinish' }),
    seeYearGoal: async () => now(),
    yearGoalEffect: async (_, step) => effectOfStep(id, step, world()),
  };
  let shown = now();
  const session = goalsSession({
    today: () => sample.day,
    find: () => shown,
    repository: () => repository,
    hasEvent: () => false,
    put: async (goal) => {
      shown = goal;
      onChange(goal);
    },
    // It shows what was done, and there is nothing to take back.
    say: () => {},
    show: async () => {},
  });
  return { day: sample.day, first: shown, session };
}
