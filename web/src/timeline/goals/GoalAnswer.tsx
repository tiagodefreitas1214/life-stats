// What a goal's card ends in (docs/specs/design/goals.md, "Writing in a goal"): "+1" beside its total, or the button that
// opens its box, by how the goal is written in (goals/box.ts); while it is open, "Close".
import { goalReading } from '../../data';
import { writtenWith, type WrittenWith } from '../../goals/box';
import { t } from '../../i18n';
import type { Day } from '../../model/types';
import { OpenButton, PlusPill } from '../../parts/AnswerButtons';
import type { YearGoal } from '../../repository/types';
import { grouped } from './amounts';
import { useSession } from './desk';

const ASKS: Record<Exclude<WrittenWith, 'items'>, string> = {
  plus: 'yearGoals.add',
  add: 'yearGoals.add',
  value: 'yearGoals.write',
  result: 'yearGoals.result',
  once: 'yearGoals.didIt',
};

/** The word on what a goal is written in with: "+1", "Write", "I did it!"; null for a list, whose items are pressed. */
export function answerWord(goal: YearGoal, today: Day): string | null {
  const how = writtenWith(goal, today);
  return how === null || how === 'items' ? null : how === 'plus' ? '+1' : t(ASKS[how]);
}

interface GoalAnswerProps {
  goal: YearGoal;
  today: Day;
  open: boolean;
  /** The presses on "+1" still being written. */
  taps: number;
}

export function GoalAnswer({ goal, today, open, taps }: GoalAnswerProps) {
  const { openBox, closeBox, plusOne } = useSession();
  const { id, name, target } = goal.goal;
  const how = writtenWith(goal, today);
  if (how === null || how === 'items') return null;
  if (how === 'plus' && !open) {
    const now = goalReading(goal, today).now ?? 0;
    // As wide as the longest total it will come to, so "+1" never moves under a finger that presses quickly.
    const widest = grouped(Math.max(now + 1, target ?? 0), 0).replace(/\d/g, '0');
    return (
      <PlusPill
        total={grouped(now, 0)}
        logged
        widest={[widest]}
        totalLabel={t('row.change', { answer: grouped(now, 0), metric: name })}
        onTotal={() => openBox(id)}
        add="+1"
        addLabel={t('row.addStep', { step: '1', metric: name })}
        saving={taps ? t('log.tapsPending') : null}
        onAdd={() => plusOne(id)}
      />
    );
  }
  const word = t(ASKS[how]);
  return (
    <OpenButton
      label={open ? t('row.closeNamed', { metric: name }) : t('row.named', { word, metric: name })}
      ask={word}
      sign={how === 'once' ? 'check' : 'plus'}
      open={open}
      onClick={() => (open ? closeBox() : openBox(id))}
    />
  );
}
