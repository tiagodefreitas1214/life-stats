// A metric's History (design/creator.md, "History, deleting and pausing"), in the sheet every History has (HistorySheet.tsx):
// its entries in words, and what an Undo would do, from the repository's own planner. An undone change changes the metric, and
// the days its preview counts.
import { useState } from 'react';
import { metricLog, putMetric, repository, today as todayOf } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { MetricChange } from '../repository/types';
import { useStore } from '../useStore';
import { canUndo, datesOf, iconOfEntry, labelOf, linesOf, previewUndo, titleOf, whenOf } from './entries';
import { HistorySheet, type EntrySaid, type UndoSaid } from './HistorySheet';
import { closeEditor, refreshHistory, type HistoryOpen } from './open';
import { categoryName, categoryOf, issueText, say } from './say';

export function History({ open, def }: { open: HistoryOpen; def: MetricDef }) {
  useStore();
  const [asking, setAsking] = useState<string | null>(null);
  const asked = open.changes.find((c) => c.id === asking && canUndo(c));

  const entry = (change: MetricChange): EntrySaid => {
    const lines = linesOf(change, def, categoryOf);
    return {
      id: change.id,
      icon: iconOfEntry(change, lines, def),
      title: titleOf(change, open.changes, lines),
      dates: datesOf(change),
      lines,
      named: change.kind !== 'edit' || lines.length > 1,
      isUndone: !!change.undoneBy,
      undoLabel: canUndo(change) ? t('history.undoLabel', { when: whenOf(change.at) }) : null,
    };
  };
  const undoOf = (change: MetricChange): UndoSaid => {
    const preview = previewUndo(def, change, open.context, metricLog(def.metric.id), todayOf(), categoryName);
    const kept = preview.kept.length ? [t('history.kept', { fields: preview.kept.map(labelOf).join(', ') })] : [];
    return {
      refused: preview.issues.map(issueText).join(' '),
      effects: [...preview.effects.map((e) => say(e.key, e.values)), ...kept],
    };
  };
  return (
    <HistorySheet
      name={def.metric.name}
      entries={open.changes.map(entry)}
      foot={t('history.daysStay')}
      asked={asked ? { id: asked.id, said: undoOf(asked) } : null}
      onAsk={setAsking}
      onLeave={() => setAsking(null)}
      onUndo={async (id) => {
        putMetric(await repository().undoChange(id));
        await refreshHistory();
      }}
      onClose={closeEditor}
    />
  );
}
