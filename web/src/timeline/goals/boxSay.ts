// What is said of something written in a year goal (docs/specs/design/goals.md, "Writing in a goal"): what will happen, under
// "Done", worked out by the repository's own planner (`yearGoalEffect`); what was done, in the message; and what closing a
// box would lose. The rest of what the page says of a goal is in say.ts.
import type { Piece } from '../../editor/entries';
import { leftFrom, leftOf } from '../../goals/ahead';
import type { YearGoalDef } from '../../goals/defs';
import { averageRounded, isPlusOne } from '../../goals/drawing';
import type { GoalReading } from '../../goals/reading';
import { lastAdded, type TakenBack } from '../../goals/total';
import { t } from '../../i18n';
import type { Day, GoalEntryRow, YearGoalRow } from '../../model/types';
import type { YearGoalEffect, YearGoalStep } from '../../repository/types';
import { named } from '../../shell/notice';
import { amountText } from './amounts';
import { counted, fullDay, inSentence, numberSaid, shortDay } from './say';
import type { Box } from './session';

/** A goal's number as a message says it: "8 of 12 books", "77.1 kg, 2.1 kg to go", "8.06 on average, 5 results". */
export function progressSaid(def: YearGoalDef, reading: GoalReading, today: Day): string {
  const { big, small } = numberSaid(def, reading, today);
  if (!small) return big;
  // A value and what is left of it are two numbers; everywhere else the second part goes on with the first.
  return big + (def.goal.kind === 'value' && leftOf(def) !== null ? ', ' : ' ') + small;
}

/** An item, or a goal that is done or not, on the day it was done: "Dublin, done today". */
export const itemSaid = (name: string, day: Day, today: Day): Piece[] =>
  day === today ? named('yearGoals.doneToday', name) : named('yearGoals.doneOn', name, { day: fullDay(day, today) });

/** What closing a box would lose, in words; null when nothing was written in it. A day alone is nothing. */
export function lostSaid(def: YearGoalDef, first: Box, box: Box): string | null {
  if (box.kind === 'done') return first.kind === 'done' && box.words !== first.words ? t('yearGoals.yourWords') : null;
  if (box.kind !== 'item' && box.n !== null) {
    const way = box.kind === 'amount' ? box.way : 1;
    if (first.kind !== box.kind || box.n !== first.n) return inSentence(def.goal, way * box.n);
  }
  const before = first.kind === 'done' ? '' : first.note;
  return box.note.trim() !== before.trim() ? t('yearGoals.yourNote') : null;
}

// ------------------------------------------------------------ what "Done" will do

/** One of the user's entries in a sentence, by its note, or by its day alone. */
const ofEntry = (
  start: string,
  { note, day }: GoalEntryRow,
  today: Day,
  more: Record<string, unknown> = {},
): Piece[] => {
  const values = { ...more, day: shortDay(day, today) };
  return note ? named(start + 'noted', note, values) : [{ text: t(start + 'plain', values) }];
};

/** What was added last, under a total that is still the same. */
export function lastSaid(def: YearGoalDef, today: Day): Piece[] | null {
  const last = lastAdded(def);
  return last && ofEntry('yearGoals.last.', last, today);
}

/** What a lower total takes back: "Norway, 14 Jun, and 2 more go", and what is left of the last one. */
function takenSaid(goal: YearGoalRow, { gone, smaller }: TakenBack, today: Day): Piece[][] {
  const [first, ...rest] = gone;
  const said: Piece[][] = [];
  if (first && !rest.length) said.push(ofEntry('yearGoals.goes.', first, today));
  if (first && rest.length)
    said.push(
      first.note
        ? named('yearGoals.goes.notedMore', first.note, { day: shortDay(first.day, today), more: rest.length })
        : [{ text: t('yearGoals.goes.plainMore', { day: shortDay(first.day, today), more: rest.length }) }],
    );
  if (smaller) said.push(ofEntry('yearGoals.smaller.', smaller.entry, today, { n: inSentence(goal, smaller.amount) }));
  return said;
}

/** What a step will do to its goal, a sentence each: its number then, and that it is reached with it, or stops being. */
export function effectSaid(def: YearGoalDef, step: YearGoalStep, effect: YearGoalEffect, today: Day): Piece[][] {
  const { takes, reached } = effect;
  const less = step.do === 'setTotal' && takes && (takes.gone.length || takes.smaller) ? takes : null;
  const number = less ? null : numberThen(def, effect);
  return [
    ...(less ? takenSaid(def.goal, less, today) : []),
    ...[number, reached && t('yearGoals.will.' + reached)].flatMap((text) => (text ? [[{ text }]] : [])),
  ];
}

function numberThen(def: YearGoalDef, { before, after }: YearGoalEffect): string | null {
  const { goal } = def;
  const target = goal.target ?? 0;
  if (after.now === null) return null;
  switch (goal.kind) {
    case 'sum': {
      const n = inSentence(goal, after.now);
      const asked = t('yearGoals.of', { asked: amountText(goal, target) });
      return t('yearGoals.will.have', { n: isPlusOne(goal) ? `${n} ${asked}` : n });
    }
    case 'value': {
      const left = leftFrom(def, after.now);
      return left > 0
        ? counted('yearGoals.will.left', left, { n: amountText(goal, left) })
        : t('yearGoals.will.meet', { n: amountText(goal, target) });
    }
    case 'average': {
      const write = (average: number) => {
        const { n, digits } = averageRounded(goal, average);
        return amountText(goal, n, { digits });
      };
      const to = write(after.now);
      if (before.now === null) return t('yearGoals.will.averageIs', { n: to });
      const from = write(before.now);
      return from === to ? t('yearGoals.will.averageStays', { n: to }) : t('yearGoals.will.averageGoes', { from, to });
    }
    default:
      return null;
  }
}
