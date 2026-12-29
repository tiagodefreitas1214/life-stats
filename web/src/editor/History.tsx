// A metric's History (design/creator.md, "History, deleting and pausing"): a sheet with every entry, newest first, each
// with its icon, its date, and what it changed, before and after. Undo first says on the same sheet what the undo will
// do, from the repository's own planner, or why it can't; confirmed, it is written as a new entry, and the list is read
// again.
import { useEffect, useRef, useState } from 'react';
import { metricLog, putMetric, repository, today as todayOf } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';
import { Button } from '../parts/Button';
import { Sheet } from '../parts/Sheet';
import type { MetricChange } from '../repository/types';
import { useStore } from '../useStore';
import {
  canUndo,
  datesOf,
  iconOfEntry,
  labelOf,
  linesOf,
  previewUndo,
  titleOf,
  whenOf,
  type FieldLine,
} from './entries';
import { closeEditor, refreshHistory, type HistoryOpen } from './open';
import { categoryName, categoryOf, issueText, problemOf, say } from './say';
import { BeforeAfter } from './Words';

/** The part of an Undo's button that its entry's id follows. */
const UNDO = 'undo-';

export function History({ open, def }: { open: HistoryOpen; def: MetricDef }) {
  useStore(); // an undo changes the metric, and the days its preview counts
  const [asking, setAsking] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  /** The entry whose question was left: the focus goes back to its Undo. */
  const left = useRef<string | null>(null);
  useEffect(() => {
    if (asking || !left.current) return;
    document.getElementById(UNDO + left.current)?.focus();
    left.current = null;
  }, [asking]);

  const asked = open.changes.find((c) => c.id === asking && canUndo(c));
  const name = <span data-user-text>{def.metric.name}</span>;
  if (!asked)
    return (
      <Sheet title={t('history.title')} sub={name} onClose={closeEditor}>
        <p className="hist-said" role="status">
          {said}
        </p>
        <ol className="hist">
          {open.changes.map((c) => (
            <Entry
              key={c.id}
              change={c}
              all={open.changes}
              def={def}
              onAsk={() => {
                setSaid('');
                setFailed('');
                setAsking(c.id);
              }}
            />
          ))}
        </ol>
        <p className="hint">{t('history.daysStay')}</p>
      </Sheet>
    );

  const preview = previewUndo(def, asked, open.context, metricLog(def.metric.id), todayOf(), categoryName);
  const refused = preview.issues.map(issueText).join(' ');
  const back = () => {
    if (busy) return;
    left.current = asked.id;
    setAsking(null);
  };
  const undo = async () => {
    setBusy(true);
    try {
      putMetric(await repository().undoChange(asked.id));
      await refreshHistory();
      setAsking(null);
      setSaid(t('history.undoneStatus'));
    } catch (e) {
      setFailed(problemOf(e));
    }
    setBusy(false);
  };
  return (
    <Sheet
      title={t('history.undoTitle')}
      sub={name}
      onClose={() => (busy ? undefined : closeEditor())}
      onBack={back}
      foot={
        <>
          <Button onClick={back}>{t('common.cancel')}</Button>
          {refused ? null : (
            <Button kind="main" icon="undo-2" saving={busy} onClick={() => void undo()}>
              {t('history.undo')}
            </Button>
          )}
        </>
      }
    >
      <div className="hist hist-asked">
        <EntryWords change={asked} all={open.changes} def={def} />
      </div>
      {refused || failed ? (
        <p className="field-problem" role="alert">
          <UiIcon name="triangle-exclamation-point" lead />
          {refused || failed}
        </p>
      ) : null}
      {refused ? null : (
        <>
          <p>{t('history.undoQuestion')}</p>
          {preview.effects.length || preview.kept.length ? (
            <ul className="hist-effects">
              {preview.effects.map((e) => (
                <li key={e.key + e.field}>{say(e.key, e.values)}</li>
              ))}
              {preview.kept.length ? (
                <li>{t('history.kept', { fields: preview.kept.map(labelOf).join(', ') })}</li>
              ) : null}
            </ul>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

interface EntryProps {
  change: MetricChange;
  all: readonly MetricChange[];
  def: MetricDef;
}

function Entry({ onAsk, ...entry }: EntryProps & { onAsk: () => void }) {
  const { change } = entry;
  return (
    <li className={change.undoneBy ? 'is-undone' : undefined}>
      <EntryWords {...entry} />
      {change.undoneBy ? <span className="hist-tag">{t('history.undone')}</span> : null}
      {canUndo(change) ? (
        <Button
          id={UNDO + change.id}
          icon="undo-2"
          aria-label={t('history.undoLabel', { when: whenOf(change.at) })}
          onClick={onAsk}
        >
          {t('history.undo')}
        </Button>
      ) : null}
    </li>
  );
}

/** What an entry says: its icon, its title, its date, and each thing it changed, before and after. */
function EntryWords({ change, all, def }: EntryProps) {
  const lines = linesOf(change, def, categoryOf);
  return (
    <>
      <span className="hist-mark">
        <UiIcon name={iconOfEntry(change, lines, def)} />
      </span>
      <div className="hist-words">
        <b>{titleOf(change, all, lines)}</b>
        <span>{datesOf(change)}</span>
      </div>
      {lines.length ? <Changed lines={lines} named={change.kind !== 'edit' || lines.length > 1} /> : null}
    </>
  );
}

/** `named`: each with the name of its field, where the entry's title doesn't say it. */
const Changed = ({ lines, named }: { lines: readonly FieldLine[]; named: boolean }) => (
  <ul className="hist-fields">
    {lines.map((l) => (
      <li key={l.field}>
        {named ? l.label + ': ' : null}
        <BeforeAfter line={l} was={t('history.was')} is={t('history.became')} />
      </li>
    ))}
  </ul>
);
