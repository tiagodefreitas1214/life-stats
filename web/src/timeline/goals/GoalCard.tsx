// A year goal that is active, as its card says it (docs/specs/design/goals.md, "A card"): its icon, its name whole and its
// tag, its number, the drawing, how it is going, and until when. Drawn again only when the goal, the day or its looks change.
import { memo, type CSSProperties } from 'react';
import { goalReading } from '../../data';
import { t, useLanguage } from '../../i18n';
import { Icon } from '../../icons/Icon';
import { isIcon } from '../../icons/icons';
import { UiIcon } from '../../icons/UiIcon';
import type { Day } from '../../model/types';
import type { YearGoal } from '../../repository/types';
import { GoalDrawing } from './GoalDrawing';
import { footSaid, numberSaid, stateSaid, type StateSaid } from './say';
import type { Look } from './shown';

/** A goal's icon in a circle of its colour; with none of its own, the sign of every goal. */
export function GoalIcon({ icon, color }: { icon: string | null; color: string }) {
  return (
    <span className="goal-icon" style={{ '--tag': color } as CSSProperties}>
      {isIcon(icon) ? <Icon name={icon} /> : <UiIcon name="flag" />}
    </span>
  );
}

/** How it is going: the sign in the state's colour, its word, and the quiet part. */
export function GoalState({ said }: { said: StateSaid }) {
  return (
    <p className={'goal-state is-' + said.tone}>
      {said.icon ? <UiIcon name={said.icon} /> : null}
      <span>
        {said.word ? <b>{said.word}</b> : null}
        {said.word && said.more ? ' · ' : null}
        {said.more}
      </span>
    </p>
  );
}

type GoalCardProps = { goal: YearGoal; today: Day } & Look;

export const GoalCard = memo(function GoalCard({ goal, today, color, tag, tagColor, own }: GoalCardProps) {
  useLanguage();
  const { id, name, icon, kind } = goal.goal;
  const reading = goalReading(goal);
  const { big, small } = numberSaid(goal, reading, today);
  const state = stateSaid(goal, reading, today);
  const foot = footSaid(goal, reading, today);
  return (
    <article className="goal surface" id={'goal-' + id} data-moves={'goal-' + id}>
      <div className="goal-head">
        <GoalIcon icon={icon} color={color} />
        <div className="goal-names">
          <h4 className="goal-name" data-user-text data-about="">
            {name}
          </h4>
          {tag ? (
            <span className="goal-tag" style={{ '--tag': tagColor } as CSSProperties}>
              <span className="tag-dot" />
              <span data-user-text={own ? true : undefined}>{tag}</span>
            </span>
          ) : null}
        </div>
      </div>
      <p className="goal-number">
        <b>{big}</b> {small ? <span>{small}</span> : null}
      </p>
      <GoalDrawing def={goal} reading={reading} />
      {state ? (
        <GoalState said={state} />
      ) : kind === 'once' ? (
        <p className="hint">{t('yearGoals.notYetHint')}</p>
      ) : null}
      {foot ? <p className="goal-foot">{foot}</p> : null}
    </article>
  );
});
