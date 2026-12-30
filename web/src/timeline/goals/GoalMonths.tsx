// "Month by month" of a goal, open (docs/specs/design/goals.md, "The goal, open"): a capsule for what each month of its term
// added, as Stats draws amounts, a dot for one with nothing, and the letters of the ones to come. By year where the months
// are too many to draw. A press or the mouse on one says what it was; a screen reader has them all in its name.
import { useState, type PointerEvent } from 'react';
import { Each } from '../../charts/AmountCard';
import { capsulePlan, capsulesIn } from '../../charts/capsulePlan';
import { useSize } from '../../charts/useSize';
import { addedOver, type Added, type AddedOver } from '../../goals/months';
import { t } from '../../i18n';
import type { Day } from '../../model/types';
import type { YearGoal } from '../../repository/types';
import type { Capsule } from '../../stats/amounts';
import { toneOf } from '../../stats/tones';
import { capital, fmtDate, monthName } from '../../util';
import { signed } from './say';

const HEIGHT = 84;
/** The widest a capsule gets, as in the pictures. */
const WIDEST = 14;
/** What a letter or a year needs to stand under its capsule. */
const LETTER = 13;
const YEAR = 34;

interface Props {
  goal: YearGoal;
  today: Day;
}

export const GoalMonths = (p: Props) => (addedOver(p.goal, p.today, Infinity) ? <Months {...p} /> : null);

function Months({ goal, today }: Props) {
  const { box, width, text } = useSize();
  const [at, setAt] = useState<number | null>(null);
  const { all, by } = addedOver(goal, today, capsulesIn(width || WIDEST * 24))!;
  const capsules = all.map((a) => capsuleOf(a, all));
  const plan = capsulePlan(capsules, { width, height: HEIGHT, widest: WIDEST });
  const said = (a: Added) => t('yearGoals.addedIn', { when: nameOf(a, by), n: signed(goal.goal, a.added ?? 0) });
  const here = at === null ? undefined : all[at];
  const point = (e: PointerEvent) => {
    const { left } = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(all.length - 1, Math.max(0, Math.floor((e.clientX - left) / plan.step))));
  };
  return (
    <section className="goal-part">
      <div className="goal-parthead">
        <h3>{t(by === 'month' ? 'yearGoals.byMonth' : 'yearGoals.byYear')}</h3>
        {here && here.added !== null ? <span className="hint">{said(here)}</span> : null}
      </div>
      <div
        ref={box}
        className="goal-months"
        role="img"
        aria-label={all
          .filter((a) => a.added)
          .map(said)
          .join('. ')}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
      >
        <svg width={width} height={HEIGHT} focusable="false">
          <Each capsules={capsules} plan={plan} parts={null} />
        </svg>
        <div className="goal-under">
          {all.map((a, i) => {
            const word = under(all, i, by, plan.step / text);
            return word ? (
              <span key={a.first} style={{ left: (i + 0.5) * plan.step }} data-here={i === at || undefined}>
                {word}
              </span>
            ) : null;
          })}
        </div>
      </div>
    </section>
  );
}

/** How strong it is goes with how much it is of the most there is. */
function capsuleOf({ first, added }: Added, all: readonly Added[]): Capsule {
  const most = Math.max(...all.map((a) => a.added ?? 0));
  return {
    first,
    last: first,
    value: added,
    counted: 0,
    line: null,
    past: false,
    tone: toneOf(added ?? 0, most, null),
  };
}

/** "June 2027", or "2027". */
const nameOf = ({ first }: Added, by: AddedOver['by']): string =>
  by === 'year' ? first.slice(0, 4) : capital(monthName(first.slice(0, 7)));

/** Under each one its letter, or its year; where there is no room for all of them, the years at their first month. */
function under(all: readonly Added[], i: number, by: AddedOver['by'], room: number): string | null {
  const { first } = all[i]!;
  const year = first.slice(0, 4);
  if (by === 'month' && room >= LETTER) return fmtDate(first, { month: 'narrow' });
  if (by === 'year' && room >= YEAR) return year;
  const every = by === 'year' ? 1 : 12;
  const places = Math.max(1, Math.ceil(YEAR / (room * every)));
  const starts = all.filter((a) => by === 'year' || a.first.endsWith('-01-01'));
  const n = starts.indexOf(all[i]!);
  return n >= 0 && n % places === 0 ? year : null;
}
