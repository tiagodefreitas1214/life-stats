// How far a goal is, drawn (goals/drawing.ts says what): pieces, a bar with a mark where it would be by now, a value's way
// from its start to its number, or a line with a dot for each result. The words beside it say the same, so it is hidden from
// a screen reader, but for the numbers written on it.
import type { CSSProperties } from 'react';
import { drawingOf } from '../../goals/drawing';
import type { YearGoalDef } from '../../goals/defs';
import type { GoalReading } from '../../goals/reading';
import { t } from '../../i18n';
import { amountText } from './amounts';

const at = (share: number) => ({ '--at': share }) as CSSProperties;

export function GoalDrawing({ def, reading }: { def: YearGoalDef; reading: GoalReading }) {
  const drawn = drawingOf(def, reading);
  const { goal } = def;
  switch (drawn?.kind) {
    case undefined:
      return null;
    case 'pieces':
      return (
        <div className="goal-pieces" aria-hidden="true">
          {Array.from({ length: drawn.all }, (_, i) => (
            <span key={i} className={i >= drawn.done ? '' : i >= drawn.done - drawn.extra ? 'is-extra' : 'is-done'} />
          ))}
        </div>
      );
    case 'bar':
      return (
        <div className="goal-bar" aria-hidden="true">
          <span className="goal-fill" style={at(drawn.share)} />
          {drawn.mark === null ? null : <span className="goal-mark" style={at(drawn.mark)} />}
        </div>
      );
    case 'way':
      return (
        <div>
          <div className="goal-bar" aria-hidden="true">
            <span className="goal-fill" style={at(drawn.share)} />
            <span className="goal-point" style={at(drawn.share)} />
          </div>
          <div className="goal-ends">
            <span>{amountText(goal, goal.start_value!)}</span>
            <b>{amountText(goal, goal.target!)}</b>
          </div>
        </div>
      );
    case 'dots':
      return (
        <div className="goal-line">
          {drawn.dots.map((dot) => (
            <span key={dot} className="goal-dot" style={at(dot)} />
          ))}
          <span className="goal-mark" style={at(drawn.mark)} />
          <span className="goal-asked" style={at(drawn.mark)}>
            {t('yearGoals.goalIs', { n: amountText(goal, goal.target!) })}
          </span>
        </div>
      );
  }
}
