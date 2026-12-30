// The way of a value, in the goal, open (docs/specs/design/goals.md, "The goal, open"): a small line of what was written over
// its term, with the number to reach across it. Its numbers are in the list under it, so it is hidden from a screen reader.
import { smooth, type Point } from '../../charts/scale';
import { useSize } from '../../charts/useSize';
import { valueLine, type ValueLine } from '../../goals/months';
import { t } from '../../i18n';
import type { Day } from '../../model/types';
import type { YearGoal } from '../../repository/types';
import { amountText } from './amounts';
import { shortDay } from './say';

const HEIGHT = 84;

interface Props {
  goal: YearGoal;
  today: Day;
}

export function GoalWay(p: Props) {
  const line = valueLine(p.goal, p.today);
  return line && <Way {...p} line={line} />;
}

function Way({ goal, today, line }: Props & { line: ValueLine }) {
  const { box, width } = useSize();
  // A dot is 8 px wide, and stays whole at the ends.
  const at = ({ x, y }: { x: number; y: number }): Point => [4 + x * (width - 8), HEIGHT * (1 - y)];
  const points = line.points.map(at);
  const asked = HEIGHT * (1 - line.asked);
  const { goal: row } = goal;
  return (
    <section className="goal-part">
      <div className="goal-parthead">
        <h3>{t('yearGoals.theWay')}</h3>
        <span className="hint">{t('yearGoals.goalIs', { n: amountText(row, row.target!) })}</span>
      </div>
      <div ref={box} aria-hidden="true">
        <svg className="goal-way" width={width} height={HEIGHT} focusable="false">
          <path className="am-line" d={`M0 ${asked}H${width}`} />
          <path className="spark-line" d={smooth(points)} />
          <path className="goal-waydots" d={points.map(([x, y]) => `M${x} ${y}h0.01`).join('')} />
        </svg>
        <div className="goal-ends">
          <span>{shortDay(line.from, today)}</span>
          <span>{shortDay(line.to, today)}</span>
        </div>
      </div>
    </section>
  );
}
