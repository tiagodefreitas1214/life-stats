// The checklist of a goal on its card (docs/specs/design/goals.md, "A checklist"): the first items that are still to do,
// each a button with an empty circle, which one press ticks today; with nothing left, the names in one quiet line.
import { useEffect, useRef, type MouseEvent } from 'react';
import { itemsOnCard } from '../../goals/items';
import { writtenWith } from '../../goals/box';
import { inAlphabet } from '../../goals/order';
import { live } from '../../goals/defs';
import { t, useLanguage } from '../../i18n';
import type { Day } from '../../model/types';
import type { YearGoal } from '../../repository/types';
import { allOf } from '../../util';
import { useSession } from './desk';

const namesOf = (items: readonly { name: string }[]) => allOf(items.map((i) => i.name));

export function GoalItems({ goal, today }: { goal: YearGoal; today: Day }) {
  const language = useLanguage();
  const { tickItem } = useSession();
  const list = useRef<HTMLDivElement>(null);
  /** The place of the one that was just ticked, which the focus goes back to. */
  const ticked = useRef<number | null>(null);
  const { first, done, left, toGo } = itemsOnCard(goal, language);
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
      <p className="hint">
        {left === 0
          ? t('yearGoals.items.more', { count: toGo })
          : left === toGo
            ? t('yearGoals.items.toGo', { count: left })
            : t('yearGoals.items.some', { count: left, all: toGo })}
      </p>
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
    </div>
  );
}

const Names = ({ children }: { children: string }) => (
  <p className="goal-itemnames hint" data-user-text>
    {children}
  </p>
);
