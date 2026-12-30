// The "⋯" of a year goal, on its card, on its line and in its sheet, and the choices of it that stand as buttons
// (docs/specs/design/goals.md, "Changing a goal, and its end"). What a goal offers is goals/acts.ts's to say.
import type { CSSProperties } from 'react';
import { goalReading } from '../../../data';
import { actsOf, type GoalAct } from '../../../goals/acts';
import { t } from '../../../i18n';
import { Button } from '../../../parts/Button';
import { Menu } from '../../../parts/Menu';
import type { YearGoal } from '../../../repository/types';
import { lookOf } from '../shown';
import { ACT_ICONS, doAct } from './acts';

export function GoalMenu({ goal }: { goal: YearGoal }) {
  const { id, name } = goal.goal;
  return (
    <Menu
      label={t('goalEdit.options', { name })}
      title={{
        mark: <span className="tag-dot" style={{ '--tag': lookOf(goal).color } as CSSProperties} />,
        name,
        own: true,
      }}
      items={() =>
        actsOf(goalReading(goal).group).map((act) => ({
          icon: ACT_ICONS[act],
          text: t('goalEdit.act.' + act),
          danger: act === 'delete',
          onPick: () => void doAct(act, id),
        }))
      }
    />
  );
}

interface ActButtonsProps {
  acts: readonly GoalAct[];
  onPress: (act: GoalAct) => void;
}

/** Some of its choices, each a button with its icon. */
export const ActButtons = ({ acts, onPress }: ActButtonsProps) =>
  acts.map((act) => (
    <Button key={act} kind={act === 'delete' ? 'danger' : 'line'} icon={ACT_ICONS[act]} onClick={() => onPress(act)}>
      {t('goalEdit.act.' + act)}
    </Button>
  ));
