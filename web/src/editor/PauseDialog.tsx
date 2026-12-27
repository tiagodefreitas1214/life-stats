// The pause's questions (step 5.11a), in one <dialog>: from which day (today, or a past day) and until which (none:
// until resumed; it may be a later day), what a paused day does, and, when a metric in it has a "None at all" goal,
// that a slip logged on a paused day still counts. Pause does it at once; the message that says so offers Undo.
import { useId, useRef, useState } from 'react';
import { today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { named } from '../shell/notice';
import { Words } from './History';
import { closeEditor, getEditorState, type PauseOpen } from './open';
import { hasSlipGoal, metricsIn, pauseNow } from './pause';
import { useModal } from '../components/useModal';
import { DateField } from '../parts/DateField';
import { isDay } from '../parts/readDate';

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
  const badFrom = !isDay(from) || from > now;
  const badTo = !!to && (!isDay(to) || (!badFrom && to < from));

  useModal(dialog, heading);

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
          <UiIcon name="x" />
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
        <DateField
          id={id + '-from'}
          label={t('pause.from')}
          value={from}
          onChange={setFrom}
          today={now}
          max={now}
          hint={t('pause.fromHint')}
          problem={from ? null : t('pause.badFrom')}
        />
        <DateField
          id={id + '-to'}
          label={t('pause.to')}
          value={to}
          onChange={setTo}
          today={now}
          min={badFrom ? undefined : from}
          toCome
          hint={t('pause.toHint')}
        />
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
