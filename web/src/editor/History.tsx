// A metric's History (step 5.4d): one <dialog>, opened from a Log card's menu or Settings → Metrics, with every entry
// newest first and each field it changed, before and after. Undo first says what the undo will do, from the
// repository's own planner, or why it can't; confirmed, it is written as a new entry, and the list is read again.
import { Fragment, useEffect, useRef, useState } from 'react';
import { metricLog, putMetric, repository, today as todayOf } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { MetricRefused } from '../repository/edit';
import type { MetricChange } from '../repository/types';
import { useStore } from '../useStore';
import { canUndo, labelOf, linesOf, previewUndo, titleOf, whenOf, type Piece } from './entries';
import { closeEditor, getEditorState, refreshHistory, type HistoryOpen } from './open';
import { categoryName, categoryOf, issueText, say } from './say';

/**
 * Pieces of words, the user's own marked so they are never translated. The page's own words are plain text, so the
 * spaces around a name stay in what a screen reader says ("Erase Coffee for good?").
 */
export function Words({ pieces }: { pieces: readonly Piece[] }) {
  return (
    <>
      {pieces.map((p, i) =>
        p.user ? (
          <span key={i} className="hist-theirs" data-user-text>
            {p.text}
          </span>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

export function History({ open, def }: { open: HistoryOpen; def: MetricDef }) {
  useStore(); // an undo changes the metric, and the days its preview counts
  const [asking, setAsking] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    heading.current?.focus();
    return () => {
      if (node.open && typeof node.close === 'function') node.close();
    };
  }, []);

  const undone = async () => {
    setAsking(null);
    setStatus(t('history.undoneStatus'));
    heading.current?.focus();
  };

  return (
    <dialog
      ref={dialog}
      className="editor history"
      aria-labelledby="hist-heading"
      onCancel={(e) => {
        e.preventDefault();
        closeEditor();
      }}
      onClose={(e) => {
        // As the creator's: the late close event of StrictMode's first close must not close it again.
        if (!e.currentTarget.open && getEditorState().history) closeEditor();
      }}
    >
      <div className="ed-top">
        <div className="ed-where">
          <span data-user-text>{def.metric.name}</span>
          <span className="hint">{t('history.entries', { count: open.changes.length })}</span>
        </div>
        <button className="iconbtn" type="button" aria-label={t('editor.close')} onClick={closeEditor}>
          ×
        </button>
      </div>
      <div className="ed-body">
        <h2 id="hist-heading" tabIndex={-1} ref={heading}>
          {t('history.title')}
        </h2>
        <p className="hist-status" role="status">
          {status}
        </p>
        <ol className="hist">
          {open.changes.map((c) => (
            <Entry
              key={c.id}
              change={c}
              all={open.changes}
              def={def}
              open={open}
              asking={asking === c.id}
              onAsk={(ask) => {
                setStatus('');
                setAsking(ask ? c.id : null);
              }}
              onUndone={() => void undone()}
            />
          ))}
        </ol>
      </div>
    </dialog>
  );
}

interface EntryProps {
  change: MetricChange;
  all: readonly MetricChange[];
  def: MetricDef;
  open: HistoryOpen;
  asking: boolean;
  onAsk: (ask: boolean) => void;
  onUndone: () => void;
}

/** One entry: its title, when, each field before and after, and its Undo. */
function Entry({ change, all, def, open, asking, onAsk, onUndone }: EntryProps) {
  const lines = linesOf(change, def, categoryOf);
  const when = whenOf(change.at);
  const undoButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  useEffect(() => {
    // Back from the question: the focus goes back to the Undo it came from.
    if (wasAsking.current && !asking) undoButton.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  return (
    <li className={change.undoneBy ? 'undone' : undefined}>
      <div className="hist-head">
        <strong>{titleOf(change, all)}</strong>
        <span className="hint">{when}</span>
        {change.undoneBy ? <span className="hist-tag">{t('history.undone')}</span> : null}
      </div>
      {lines.length ? (
        <ul className="hist-fields">
          {lines.map((l) => (
            <li key={l.field}>
              <span className="hist-label">{l.label}:</span> <Words pieces={l.before} />
              {' → '}
              <Words pieces={l.after} />
            </li>
          ))}
        </ul>
      ) : null}
      {canUndo(change) && !asking ? (
        <button
          ref={undoButton}
          className="textbtn"
          type="button"
          aria-label={t('history.undoLabel', { when })}
          onClick={() => onAsk(true)}
        >
          {t('history.undo')}
        </button>
      ) : null}
      {asking ? (
        <UndoQuestion change={change} def={def} open={open} onCancel={() => onAsk(false)} onUndone={onUndone} />
      ) : null}
    </li>
  );
}

interface UndoProps {
  change: MetricChange;
  def: MetricDef;
  open: HistoryOpen;
  onCancel: () => void;
  onUndone: () => void;
}

/** What the undo will do, or why it can't, before anything is written. */
function UndoQuestion({ change, def, open, onCancel, onUndone }: UndoProps) {
  const today = todayOf();
  const preview = previewUndo(def, change, open.context, metricLog(def.metric.id), today, categoryName);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);

  const refused = preview.issues.length > 0;
  const sentences = preview.effects.map((e) => say(e.key, e.values));
  if (preview.kept.length) {
    sentences.push(t('history.kept', { fields: preview.kept.map(labelOf).join(', ') }));
  }
  const confirm = async () => {
    setBusy(true);
    try {
      putMetric(await repository().undoChange(change.id));
      await refreshHistory();
      onUndone();
    } catch (e) {
      setBusy(false);
      setFailed(
        e instanceof MetricRefused
          ? e.issues.map(issueText).join(' ')
          : t('common.notSaved', { message: e instanceof Error ? e.message : String(e) }),
      );
    }
  };

  return (
    <div className="hist-undo" role="group" aria-label={t('history.undoTitle')}>
      {refused ? (
        <p className="ed-problem" role="alert">
          {preview.issues.map(issueText).join(' ')}
        </p>
      ) : (
        <>
          <p className="hist-ask">{t('history.undoQuestion')}</p>
          {sentences.length ? (
            <ul>
              {sentences.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      {failed ? (
        <p className="ed-problem" role="alert">
          {failed}
        </p>
      ) : null}
      <div className="hist-actions">
        {refused ? null : (
          <button ref={first} className="primary" type="button" disabled={busy} onClick={() => void confirm()}>
            {busy ? t('common.saving') : t('history.undoConfirm')}
          </button>
        )}
        <button ref={refused ? first : undefined} type="button" onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}
