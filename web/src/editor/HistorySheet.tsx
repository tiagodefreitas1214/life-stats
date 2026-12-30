// The History of a metric or of a year goal (design/creator.md, "History, deleting and pausing"): a sheet with every entry,
// newest first, each with its icon, its date, and what it changed, before and after. Undo first says on the same sheet what
// the undo will do, or why it can't; confirmed, it is written as a new entry, and the list is read again. What each entry says
// is worked out by whoever opens it (History.tsx, timeline/goals/edit/GoalHistory.tsx).
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';
import { Button } from '../parts/Button';
import { Sheet } from '../parts/Sheet';
import type { FieldLine } from './entries';
import { problemOf } from './say';
import { BeforeAfter } from './Words';

/** One entry, in words. */
export interface EntrySaid {
  id: string;
  icon: UiIconName;
  title: string;
  /** When it was made. */
  dates: string;
  lines: readonly FieldLine[];
  /** Each line with the name of its field, where the title doesn't say it. */
  named: boolean;
  isUndone: boolean;
  /** The whole name of its Undo; null when it can't be undone from here. */
  undoLabel: string | null;
}

/** What an Undo would do, in sentences, or why it is refused. */
export interface UndoSaid {
  refused: string;
  effects: readonly string[];
}

interface HistorySheetProps {
  /** Whose it is. */
  name: string;
  entries: readonly EntrySaid[];
  /** The quiet line under them. */
  foot: string;
  /** The entry whose Undo was pressed, and what it would do. */
  asked: { id: string; said: UndoSaid } | null;
  onAsk: (id: string) => void;
  /** Its Undo was left, or it is done. */
  onLeave: () => void;
  onUndo: (id: string) => Promise<void>;
  onClose: () => void;
}

/** The part of an Undo's button that its entry's id follows. */
const UNDO = 'undo-';

export function HistorySheet({ entries, foot, asked, onAsk, onLeave, onUndo, onClose, ...p }: HistorySheetProps) {
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  /** The entry whose question was left: the focus goes back to its Undo. */
  const left = useRef<string | null>(null);
  const entry = asked ? entries.find((e) => e.id === asked.id) : undefined;
  const isAsked = !!asked && !!entry;
  useEffect(() => {
    if (isAsked || !left.current) return;
    document.getElementById(UNDO + left.current)?.focus();
    left.current = null;
  }, [isAsked]);

  const name = <span data-user-text>{p.name}</span>;
  if (!asked || !entry)
    return (
      <Sheet title={t('history.title')} sub={name} onClose={onClose}>
        <p className="hist-said" role="status">
          {said}
        </p>
        <ol className="hist">
          {entries.map((e) => (
            <li key={e.id} className={e.isUndone ? 'is-undone' : undefined}>
              <EntryWords entry={e} />
              {e.isUndone ? <span className="hist-tag">{t('history.undone')}</span> : null}
              {e.undoLabel === null ? null : (
                <Button
                  id={UNDO + e.id}
                  icon="undo-2"
                  aria-label={e.undoLabel}
                  onClick={() => {
                    setSaid('');
                    setFailed('');
                    onAsk(e.id);
                  }}
                >
                  {t('history.undo')}
                </Button>
              )}
            </li>
          ))}
        </ol>
        <p className="hint">{foot}</p>
      </Sheet>
    );

  const { refused, effects } = asked.said;
  const back = () => {
    if (busy) return;
    left.current = asked.id;
    onLeave();
  };
  const undo = async () => {
    setBusy(true);
    try {
      await onUndo(asked.id);
      onLeave();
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
      onClose={() => (busy ? undefined : onClose())}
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
        <EntryWords entry={entry} />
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
          {effects.length ? (
            <ul className="hist-effects">
              {effects.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

/** What an entry says: its icon, its title, its date, and each thing it changed, before and after. */
const EntryWords = ({ entry: { icon, title, dates, lines, named } }: { entry: EntrySaid }) => (
  <>
    <span className="hist-mark">
      <UiIcon name={icon} />
    </span>
    <div className="hist-words">
      <b>{title}</b>
      <span>{dates}</span>
    </div>
    {lines.length ? (
      <ul className="hist-fields">
        {lines.map((l) => (
          <li key={l.field}>
            {named ? l.label + ': ' : null}
            <BeforeAfter line={l} was={t('history.was')} is={t('history.became')} />
          </li>
        ))}
      </ul>
    ) : null}
  </>
);
