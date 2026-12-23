// The pause's questions (step 5.11a), in one <dialog>: from which day (today, or a past day) and until which (none:
// until resumed; it may be a later day), what a paused day does, and, when a metric in it has a "None at all" goal,
// that a slip logged on a paused day still counts. Pause does it at once; the message that says so offers Undo.
import { useEffect, useId, useRef, useState } from 'react';
import { today } from '../data';
import { t } from '../i18n';
import { named } from '../shell/notice';
import { Words } from './History';
import { closeEditor, getEditorState, type PauseOpen } from './open';
import { hasSlipGoal, metricsIn, pauseNow } from './pause';

export function PauseDialog({ open }: { open: PauseOpen }) {
  const { scope, name } = open.for;
  const now = today();
  const [from, setFrom] = useState(now);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const kind = 'metric' in scope ? 'metric' : 'category' in scope ? 'category' : 'everything';
  const count = kind === 'metric' ? 1 : metricsIn(scope).length;
  const badFrom = !from || from > now;
  const badTo = !!to && !badFrom && to < from;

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

  const title = kind === 'everything' ? [{ text: t('pause.title.everything') }] : named('pause.title.' + kind, name);
  return (
    <dialog
      ref={dialog}
      className="editor pausing"
      aria-labelledby={id + '-heading'}
      onCancel={(e) => {
        e.preventDefault();
        closeEditor();
      }}
      onClose={(e) => {
        // As the creator's: the late close event of StrictMode's first close must not close it again.
        if (!e.currentTarget.open && getEditorState().pausing) closeEditor();
      }}
    >
      <div className="ed-top">
        <div className="ed-where">{kind === 'metric' ? <span data-user-text>{name}</span> : null}</div>
        <button className="iconbtn" type="button" aria-label={t('editor.close')} onClick={closeEditor}>
          ×
        </button>
      </div>
      <form
        className="ed-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (badFrom || badTo || busy) return;
          setBusy(true);
          closeEditor();
          void pauseNow(open.for, from, to || null, open.options);
        }}
      >
        <h2 id={id + '-heading'} tabIndex={-1} ref={heading}>
          <Words pieces={title} />
        </h2>
        {kind === 'metric' ? null : <p>{t('pause.which', { count })}</p>}
        <p>{t('pause.what')}</p>
        {hasSlipGoal(scope) ? <p>{t('pause.slips')}</p> : null}
        <div className="ed-field">
          <label htmlFor={id + '-from'}>{t('pause.from')}</label>
          <input
            id={id + '-from'}
            className="text"
            type="date"
            value={from}
            max={now}
            required
            aria-invalid={badFrom || undefined}
            aria-describedby={id + '-from-hint'}
            onChange={(e) => setFrom(e.currentTarget.value)}
          />
          <div className={badFrom ? 'ed-problem' : 'hint'} id={id + '-from-hint'}>
            {t(badFrom ? 'pause.badFrom' : 'pause.fromHint')}
          </div>
        </div>
        <div className="ed-field">
          <label htmlFor={id + '-to'}>{t('pause.to')}</label>
          <input
            id={id + '-to'}
            className="text"
            type="date"
            value={to}
            min={from || undefined}
            aria-invalid={badTo || undefined}
            aria-describedby={id + '-to-hint'}
            onChange={(e) => setTo(e.currentTarget.value)}
          />
          <div className={badTo ? 'ed-problem' : 'hint'} id={id + '-to-hint'}>
            {t(badTo ? 'pause.badTo' : 'pause.toHint')}
          </div>
        </div>
        <div className="del-actions">
          <button className="textbtn" type="button" onClick={closeEditor}>
            {t('common.cancel')}
          </button>
          <button className="primary" type="submit" disabled={badFrom || badTo || busy}>
            {t('pause.confirm')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
