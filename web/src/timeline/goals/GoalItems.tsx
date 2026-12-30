// The checklist of a goal on its card (docs/specs/design/goals.md, "A checklist"): the first items that are still to do,
// each a button with an empty circle, which one press ticks today; with nothing left, the names in one quiet line; and the way
// to the rest, in the goal, open.
import { useEffect, useRef, type MouseEvent } from 'react';
import { itemsOnCard, type ItemsOnCard } from '../../goals/items';
import { writtenWith } from '../../goals/box';
import { inAlphabet } from '../../goals/order';
import { live } from '../../goals/defs';
import { t, useLanguage } from '../../i18n';
import { UiIcon } from '../../icons/UiIcon';
import type { Day } from '../../model/types';
import { Button } from '../../parts/Button';
import type { YearGoal } from '../../repository/types';
import { allOf } from '../../util';
import { useSession } from './desk';
import type { OpenIt } from './GoalCard';
import { toGoSaid } from './say';

const namesOf = (items: readonly { name: string }[]) => allOf(items.map((i) => i.name));

interface GoalItemsProps {
  goal: YearGoal;
  today: Day;
  /** Opens the goal; none for a card that is only tried. */
  onOpen: OpenIt | undefined;
}

export function GoalItems({ goal, today, onOpen }: GoalItemsProps) {
  const language = useLanguage();
  const { tickItem } = useSession();
  const list = useRef<HTMLDivElement>(null);
  /** The place of the one that was just ticked, which the focus goes back to. */
  const ticked = useRef<number | null>(null);
  const { first, done, left, toGo, rest } = itemsOnCard(goal, language);
  const shown = first.map((i) => i.id).join();
  useEffect(() => {
    const at = ticked.current;
    if (at === null) return;
    ticked.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const boxes = list.current?.querySelectorAll('button') ?? [];
    (boxes[Math.min(at, boxes.length - 1)] ?? list.current)?.focus({ preventScroll: true });
  }, [shown]);

  if (writtenWith(goal, today) === null) return <Names>{namesOf(inAlphabet(live(goal.items), language))}</Names>;
  if (!first.length)
    return (
      <div className="goal-items" ref={list} tabIndex={-1}>
        <Names>{namesOf(done)}</Names>
        <Rest rest={rest} goal={goal} onOpen={onOpen} />
      </div>
    );
  const press = (e: MouseEvent, id: string, at: number) => {
    // The second press of a double one falls on the item that took its place.
    if (e.detail > 1) return;
    ticked.current = at;
    void tickItem(goal.goal.id, id);
  };
  const { name } = goal.goal;
  return (
    <div className="goal-items" ref={list} tabIndex={-1}>
      <p className="hint">{toGoSaid(left, toGo)}</p>
      <div className="goal-ticks" role="group" aria-label={t('yearGoals.items.in', { name })}>
        {first.map((item, at) => (
          <button
            key={item.id}
            type="button"
            role="checkbox"
            aria-checked={false}
            className="goal-tick"
            data-moves={'item-' + item.id}
            data-user-text
            onClick={(e) => press(e, item.id, at)}
          >
            <span className="goal-tick-mark" />
            <span>{item.name}</span>
          </button>
        ))}
      </div>
      <Rest rest={rest} goal={goal} onOpen={onOpen} />
    </div>
  );
}

/** What opens the whole list: "See all · 12", or "See what's done · 8", already moved down to it. */
function Rest({ rest, goal, onOpen }: { rest: ItemsOnCard['rest'] } & Pick<GoalItemsProps, 'goal' | 'onOpen'>) {
  if (!rest || !onOpen) return null;
  const isDone = rest.is === 'done';
  const word = t(isDone ? 'yearGoals.whatIsDone' : 'yearGoals.everything', { count: rest.count });
  return (
    <Button
      kind="text"
      className="goal-rest"
      aria-label={t('row.named', { word, metric: goal.goal.name })}
      onClick={() => onOpen(goal.goal.id, { atDone: isDone })}
    >
      {word}
      <UiIcon name="chevron-right" />
    </Button>
  );
}

const Names = ({ children }: { children: string }) => (
  <p className="goal-itemnames hint" data-user-text>
    {children}
  </p>
);
