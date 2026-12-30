// A year goal's History (docs/specs/design/goals.md, "Changing a goal, and its end"), in the sheet every History has
// (editor/HistorySheet.tsx): each change in words, and what an Undo of it would do, or why it can't be, asked of the
// Repository before it is done.
import { useState } from 'react';
import { repository, today as todayOf } from '../../../data';
import { HistorySheet, type EntrySaid, type UndoSaid } from '../../../editor/HistorySheet';
import { whenOf } from '../../../editor/entries';
import { problemOf } from '../../../editor/say';
import { t } from '../../../i18n';
import type { YearGoal, YearGoalChange } from '../../../repository/types';
import { useStore } from '../../../useStore';
import { putChanged } from './acts';
import { canUndoChange, dateOfChange, goalLines, iconOfChange, titleOfChange, undoSaid } from './changeSay';
import { refreshHistory } from './open';

interface GoalHistoryProps {
  goal: YearGoal;
  changes: readonly YearGoalChange[];
  onClose: () => void;
}

export function GoalHistory({ goal, changes, onClose }: GoalHistoryProps) {
  useStore();
  const today = todayOf();
  const { id, name } = goal.goal;
  const [asked, setAsked] = useState<{ id: string; said: UndoSaid } | null>(null);

  const entry = (change: YearGoalChange): EntrySaid => {
    const lines = goalLines(change.fields, goal.goal, today);
    return {
      id: change.id,
      icon: iconOfChange(change, lines),
      title: titleOfChange(change, changes, lines),
      dates: dateOfChange(change),
      lines,
      named: change.kind !== 'edit' || lines.length > 1,
      isUndone: !!change.undoneBy,
      undoLabel: canUndoChange(change) ? t('history.undoLabel', { when: whenOf(change.at) }) : null,
    };
  };
  const askUndo = async (change: string) => {
    let said: UndoSaid;
    try {
      const effect = await repository().yearGoalEffect(id, { do: 'undo', change });
      said = {
        refused: '',
        effects: undoSaid(
          changes.find((c) => c.id === change)!,
          effect,
        ),
      };
    } catch (e) {
      said = { refused: problemOf(e), effects: [] };
    }
    setAsked({ id: change, said });
  };
  return (
    <HistorySheet
      name={name}
      entries={changes.map(entry)}
      foot={t('goalEdit.historyFoot')}
      asked={asked}
      onAsk={(change) => void askUndo(change)}
      onLeave={() => setAsked(null)}
      onUndo={async (change) => {
        const now = await repository().undoYearGoalChange(change);
        if (now) await putChanged(now);
        await refreshHistory();
      }}
      onClose={onClose}
    />
  );
}
