// A year goal, open (docs/specs/design/goals.md, "The goal, open"): all that its card says, larger, with what it takes from now
// on; the button that writes in it; why it was set; month by month, or how its value has gone; and what was written, to
// change it, or the whole list. A long one opens on a second page. Opening it is what checks it (`see`).
import { useEffect, useRef, useState } from 'react';
import { CardBoundary } from '../../components/CardBoundary';
import { goalReading, today as todayNow } from '../../data';
import { nearActs } from '../../goals/acts';
import { writtenWith } from '../../goals/box';
import { t, useLanguage } from '../../i18n';
import { UiIcon } from '../../icons/UiIcon';
import type { Day } from '../../model/types';
import { Button } from '../../parts/Button';
import { Sheet } from '../../parts/Sheet';
import type { YearGoal } from '../../repository/types';
import { NoticeBar } from '../../shell/NoticeBar';
import { GoalAnswer } from './GoalAnswer';
import { GoalBox } from './GoalBox';
import { GoalIcon, GoalState, GoalTag } from './GoalCard';
import { GoalDrawing } from './GoalDrawing';
import { GoalEntries, lastOf, writtenIn } from './GoalEntries';
import { GoalList } from './GoalList';
import { GoalMonths } from './GoalMonths';
import { GoalWay } from './GoalWay';
import { useSession, useSessionState } from './desk';
import { doAct } from './edit/acts';
import { ActButtons, GoalMenu } from './edit/GoalMenu';
import { closeGoal } from './open';
import { aheadSaid, footSaid, numberSaid, percentSaid, stateSaid } from './say';
import { lookOf } from './shown';
import type { OpenBox } from './session';
import { useOpenBox } from './useOpenBox';

interface OpenGoalProps {
  goal: YearGoal;
  /** Opened on what is done of its list. */
  atDone: boolean;
}

export function OpenGoal({ goal, atDone }: OpenGoalProps) {
  useLanguage();
  const today = todayNow();
  const { id, name, icon, kind } = goal.goal;
  const { see, closeBox } = useSession();
  const state = useSessionState();
  const open = state.open?.goal === id ? state.open : null;
  const [all, setAll] = useState(false);
  const written = writtenIn(goal);
  const { last, all: count } = lastOf(written);
  // A box that opens on one of the old ones ("Recover") is on the second page.
  if (!all && open?.on && written.slice(last.length).some((w) => w.id === open.on)) setAll(true);
  const isAll = all && count !== null;

  useEffect(() => see(id), [id, see]);
  useEffect(() => {
    if (atDone) document.querySelector('.goal-part.is-done')?.scrollIntoView?.({ block: 'start' });
  }, [atDone]);

  const look = lookOf(goal);
  const ownName = <span data-user-text>{name}</span>;
  const entries = (shown: typeof written) => <GoalEntries goal={goal} today={today} open={open} written={shown} />;
  return (
    <Sheet
      title={isAll ? t('yearGoals.wrote') : ownName}
      sign={isAll ? undefined : <GoalIcon icon={icon} color={look.color} />}
      sub={isAll ? ownName : look.tag ? <GoalTag {...look} /> : undefined}
      onClose={closeGoal}
      onBack={
        isAll
          ? () => {
              closeBox();
              setAll(false);
            }
          : undefined
      }
      message={<NoticeBar inSheet />}
      foot={
        isAll ? undefined : (
          <>
            <span className="at-start goal-acts">
              <ActButtons acts={nearActs(goalReading(goal).group)} onPress={(act) => void doAct(act, id)} />
            </span>
            <GoalMenu goal={goal} />
          </>
        )
      }
      step
    >
      <CardBoundary name="goal">
        <div className="goal-open">
          {isAll ? (
            entries(written)
          ) : (
            <>
              <Head goal={goal} today={today} open={open?.on === null ? open : null} taps={state.taps[id] ?? 0} />
              {kind === 'checklist' ? <GoalList goal={goal} today={today} open={open} atDone={atDone} /> : null}
              <GoalMonths goal={goal} today={today} />
              <GoalWay goal={goal} today={today} />
              {written.length ? (
                <section className="goal-part">
                  <h3>{t('yearGoals.wrote')}</h3>
                  {entries([...last])}
                  {count === null ? null : (
                    <Button kind="text" className="goal-more" onClick={() => setAll(true)}>
                      {t('yearGoals.everything', { count })}
                      <UiIcon name="chevron-right" />
                    </Button>
                  )}
                </section>
              ) : null}
            </>
          )}
        </div>
      </CardBoundary>
    </Sheet>
  );
}

interface HeadProps {
  goal: YearGoal;
  today: Day;
  /** The goal's own box, while it is open. */
  open: OpenBox | null;
  taps: number;
}

/** From its number to why it was set, with the button that writes in it. */
function Head({ goal, today, open, taps }: HeadProps) {
  const root = useRef<HTMLDivElement>(null);
  const keys = useOpenBox(root, open !== null);
  const { saveBox } = useSession();
  const reading = goalReading(goal);
  const { big, small } = numberSaid(goal, reading, today);
  const beside = [small, percentSaid(goal, reading, today)].filter(Boolean).join(' · ');
  const state = stateSaid(goal, reading, today);
  const ahead = aheadSaid(goal, reading, today);
  const foot = footSaid(goal, reading, today);
  const how = writtenWith(goal, today);
  const { why } = goal.goal;
  return (
    <>
      <p className="goal-number">
        <b>{big}</b> {beside ? <span>{beside}</span> : null}
      </p>
      <GoalDrawing def={goal} reading={reading} />
      {state || ahead ? (
        <div>
          {state ? <GoalState said={state} /> : null}
          {ahead ? <p className="hint">{ahead}</p> : null}
        </div>
      ) : null}
      {foot || (how && how !== 'items') ? (
        <div className="goal-writes" ref={root} tabIndex={-1} onKeyDown={keys}>
          <div className="goal-foot">
            <p>{foot}</p>
            <GoalAnswer goal={goal} today={today} open={open !== null} taps={taps} />
          </div>
          {open ? <GoalBox goal={goal} open={open} today={today} onDone={() => void saveBox()} /> : null}
        </div>
      ) : null}
      {why ? (
        <p className="goal-why hint" data-user-text>
          {why}
        </p>
      ) : null}
    </>
  );
}
