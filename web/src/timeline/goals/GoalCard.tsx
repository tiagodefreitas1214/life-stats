// A year goal that is active, as its card says it (docs/specs/design/goals.md, "A card"): its icon, its name whole and its
// tag, its number, the drawing, how it is going, until when, and what writes in it: a button that opens a box right under it,
// "+1", or the items of a checklist. Drawn again only when the goal, the day, its looks or its box change.
import { memo, useRef, type CSSProperties } from 'react';
import { goalReading } from '../../data';
import { t, useLanguage } from '../../i18n';
import { Icon } from '../../icons/Icon';
import { isIcon } from '../../icons/icons';
import { UiIcon } from '../../icons/UiIcon';
import type { Day } from '../../model/types';
import type { YearGoal } from '../../repository/types';
import { scrollToView } from '../../util';
import { GoalAnswer } from './GoalAnswer';
import { GoalBox } from './GoalBox';
import { GoalDrawing } from './GoalDrawing';
import { GoalItems } from './GoalItems';
import { useSession } from './desk';
import { footSaid, numberSaid, stateSaid, type StateSaid } from './say';
import type { OpenBox } from './session';
import type { Look } from './shown';
import { useOpenBox } from './useOpenBox';

/** A goal's icon in a circle of its colour; with none of its own, the sign of every goal. */
export function GoalIcon({ icon, color }: { icon: string | null; color: string }) {
  return (
    <span className="goal-icon" style={{ '--tag': color } as CSSProperties}>
      {isIcon(icon) ? <Icon name={icon} /> : <UiIcon name="flag" />}
    </span>
  );
}

/** A goal's tag, with its colour in a dot. */
export function GoalTag({ tag, tagColor, own }: Pick<Look, 'tag' | 'tagColor' | 'own'>) {
  return (
    <span className="goal-tag" style={{ '--tag': tagColor } as CSSProperties}>
      <span className="tag-dot" />
      <span data-user-text={own ? true : undefined}>{tag}</span>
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

/** Opens a goal, maybe already moved down to what is done of its list. */
export type OpenIt = (id: string, how?: { atDone?: boolean }) => void;

/** A goal's name: the button that opens it, which takes a press on all of the card that is nothing else's. */
export function GoalName({ id, name, onOpen }: { id: string; name: string; onOpen: OpenIt | undefined }) {
  const words = (
    <span data-user-text data-about="">
      {name}
    </span>
  );
  if (!onOpen) return words;
  return (
    <button type="button" className="goal-opener" aria-haspopup="dialog" onClick={() => onOpen(id)}>
      {words}
    </button>
  );
}

const cardId = (id: string) => 'goal-' + id;
/** Brings a goal's card into view, with the focus on it: once it is drawn. */
export function showGoalCard(id: string) {
  requestAnimationFrame(() => {
    const card = document.getElementById(cardId(id));
    if (!card) return;
    card.focus({ preventScroll: true });
    scrollToView(card, 'center');
  });
}

type GoalCardProps = {
  goal: YearGoal;
  today: Day;
  /** Its box, while it is open. */
  open: OpenBox | null;
  /** The presses on "+1" still being written. */
  taps: number;
  /** Opens the goal; none for a card that is only tried. */
  onOpen?: OpenIt;
} & Look;

export const GoalCard = memo(function GoalCard({ goal, today, open, taps, onOpen, ...look }: GoalCardProps) {
  useLanguage();
  const root = useRef<HTMLElement>(null);
  const keys = useOpenBox(root, open !== null);
  const { saveBox } = useSession();
  const { id, name, icon, kind } = goal.goal;
  const reading = goalReading(goal, today);
  const { big, small } = numberSaid(goal, reading, today);
  const state = stateSaid(goal, reading, today);
  const foot = footSaid(goal, reading, today);
  return (
    <article
      ref={root}
      className={'goal surface' + (open ? ' is-open' : '')}
      id={cardId(id)}
      data-moves={'goal-' + id}
      tabIndex={-1}
      onKeyDown={keys}
    >
      <div className="goal-face">
        <div className="goal-head">
          <GoalIcon icon={icon} color={look.color} />
          <div className="goal-names">
            <h4 className="goal-name">
              <GoalName id={id} name={name} onOpen={onOpen} />
            </h4>
            {look.tag ? <GoalTag {...look} /> : null}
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
        {kind === 'checklist' ? <GoalItems goal={goal} today={today} onOpen={onOpen} /> : null}
        <div className="goal-foot">
          <p>{foot}</p>
          <GoalAnswer goal={goal} today={today} open={open !== null} taps={taps} />
        </div>
      </div>
      {open ? <GoalBox goal={goal} open={open} today={today} onDone={() => void saveBox()} /> : null}
    </article>
  );
});
