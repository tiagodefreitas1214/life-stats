// The whole list of a checklist, in the goal, open (docs/specs/design/goals.md, "A checklist"): what is still to do and then what
// is done, each part in alphabetical order. A press ticks or unticks. What is pressed stays in its place until the goal is
// closed, so a second press never falls on another one. What is done has a pen, which opens its day and its note.
import { useRef, useState } from 'react';
import { isWritable } from '../../goals/box';
import { live } from '../../goals/defs';
import { askedOf } from '../../goals/done';
import { isOver } from '../../goals/groups';
import { inAlphabet } from '../../goals/order';
import { t, useLanguage } from '../../i18n';
import { UiIcon } from '../../icons/UiIcon';
import type { Day, GoalItemRow } from '../../model/types';
import { IconButton } from '../../parts/Button';
import type { YearGoal } from '../../repository/types';
import { GoalBox } from './GoalBox';
import { useSession } from './desk';
import { shortDay, toGoSaid } from './say';
import type { OpenBox } from './session';
import { useOpenBox } from './useOpenBox';

interface GoalListProps {
  goal: YearGoal;
  today: Day;
  /** The box that is open in this goal. */
  open: OpenBox | null;
  /** Opened on what is done: the focus starts there. */
  atDone: boolean;
}

const isDone = (item: GoalItemRow) => item.done_on !== null;

export function GoalList({ goal, today, open, atDone }: GoalListProps) {
  const language = useLanguage();
  const items = inAlphabet(live(goal.items), language);
  /** What was done as the goal opened: which part each one is in, whatever is pressed after. */
  const [wasDone] = useState(() => new Set(items.filter(isDone).map((i) => i.id)));
  const done = items.filter(isDone).length;
  const left = Math.max(0, askedOf(goal) - done);
  const parts = [
    {
      is: 'togo',
      items: items.filter((i) => !wasDone.has(i.id)),
      head:
        left === items.length - done ? counted('yearGoals.items.partToGo', left) : toGoSaid(left, items.length - done),
    },
    {
      is: 'done',
      items: items.filter((i) => wasDone.has(i.id)),
      head: counted('yearGoals.items.partDone', done),
    },
  ];
  return parts.map((part) =>
    part.items.length ? (
      <section key={part.is} className={'goal-part is-' + part.is} aria-labelledby={'goal-part-' + part.is}>
        <h3 id={'goal-part-' + part.is} tabIndex={-1} data-first={atDone && part.is === 'done' ? true : undefined}>
          {part.head}
        </h3>
        <ul className="goal-list">
          {part.items.map((item) => (
            <Item key={item.id} goal={goal} item={item} today={today} open={open?.on === item.id ? open : null} />
          ))}
        </ul>
      </section>
    ) : null,
  );
}

const counted = (key: string, count: number) => `${t(key)} ${count}`;

interface ItemProps {
  goal: YearGoal;
  item: GoalItemRow;
  today: Day;
  open: OpenBox | null;
}

function Item({ goal, item, today, open }: ItemProps) {
  const root = useRef<HTMLLIElement>(null);
  const { openBox, closeBox, saveBox, tickItem, untickItem } = useSession();
  const keys = useOpenBox(root, open !== null);
  const { id } = goal.goal;
  const ticked = isDone(item);
  const toggleBox = () => (open ? closeBox() : openBox(id, item.id));
  const words = (
    <>
      <span className="goal-tick-mark">{ticked ? <UiIcon name="check" /> : null}</span>
      <span className="goal-itemwords">
        <span data-user-text>{item.name}</span>
        {item.note ? (
          <span className="hint" data-user-text>
            {item.note}
          </span>
        ) : null}
      </span>
      {item.done_on ? <span className="hint goal-day">{shortDay(item.done_on, today)}</span> : null}
    </>
  );
  if (!isWritable(goal, today)) return <li className={'goal-item' + (ticked ? ' is-ticked' : '')}>{words}</li>;
  // Out of time, one that isn't done is never ticked by a press alone: its day is asked for first.
  const asksDay = !ticked && isOver(goal, today);
  return (
    <li ref={root} tabIndex={-1} onKeyDown={keys}>
      <div className={'goal-item' + (ticked ? ' is-ticked' : '')}>
        {asksDay ? (
          <button type="button" className="goal-check" data-opens aria-expanded={open !== null} onClick={toggleBox}>
            {words}
          </button>
        ) : (
          <button
            type="button"
            className="goal-check"
            role="checkbox"
            aria-checked={ticked}
            onClick={() => void (ticked ? untickItem : tickItem)(id, item.id)}
          >
            {words}
          </button>
        )}
        {ticked ? (
          <IconButton
            icon="square-pen"
            data-opens
            aria-expanded={open !== null}
            label={t('yearGoals.items.change', { name: item.name })}
            onClick={toggleBox}
          />
        ) : null}
      </div>
      {open ? <GoalBox goal={goal} open={open} today={today} onDone={() => void saveBox()} /> : null}
    </li>
  );
}
